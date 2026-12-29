<?php
/**
 * Plugin Name: AceWebPro MetForm Leads
 * Description: Automatically maps enquiry fields from MetForm forms to AceWebPro.
 * Version: 1.11.1
 * Requires PHP: 7.4
 */
defined('ABSPATH') || exit;

function ace_mf_extras(){
    return ['city'=>'City','company'=>'Company name','date'=>'Preferred date','time'=>'Preferred time',
        'job'=>'Job title','type'=>'Enquiry type','budget'=>'Budget','postal'=>'Postal code'];
}
function ace_mf_fields(){
    return [
        'name'=>'full-name,name,your-name,contact-name,customer-name,first-name,fname,given-name',
        'surname'=>'last-name,surname,lname,family-name',
        'email'=>'email,email-address,your-email,user-email,contact-email,customer-email,mail',
        'phone'=>'phone,phone-number,mobile,mobile-number,contact-number,telephone,telephone-number,tel,your-phone,whatsapp-number',
        'service'=>'service,services,subject,interested-in,service-required,service-type,select-service,your-subject',
        'message'=>'message,textarea,enquiry,inquiry,comments,comment,description,your-message,questions,details'
    ]+array_fill_keys(array_keys(ace_mf_extras()),'');
}

// Existing sites keep their original form allowlist until an administrator opts in.
function ace_mf_config(){
    $c=get_option('ace_mf_config',[]);
    if(!is_array($c))$c=[];
    $c+=['mode'=>isset($c['ids'])?'selected':'all','ids'=>[],'exclude'=>[],'overrides'=>[]];
    $legacy=['mf-name,mf-full-name,name,full-name,mf-first-name,first-name','mf-last-name,last-name',
        'mf-email,email,your-email','mf-phone,mf-telephone,phone,mobile,tel',
        'mf-service,service,mf-subject,subject','mf-message,mf-textarea,message,your-message'];
    foreach(ace_mf_fields() as $field=>$default){
        $old=array_shift($legacy);
        if(!isset($c[$field])||(!isset($c['version'])&&$c[$field]===$old))$c[$field]=$default;
    }
    if($c['name']==='full-name,name,your-name,contact-name,customer-name,first-name,fname,given-name'){
        $c['name'].=',applicant-name,candidate-name,client-name,contact-person,first-and-last-name,your-full-name,user-name-full';
    }
    if(!isset($c['auto_answers']))$c['auto_answers']=empty($c['key']);
    return $c;
}
function ace_mf_enabled($id,$c){
    return $id>0&&!empty($c['key'])&&!in_array($id,$c['exclude'],true)
        &&($c['mode']==='all'||($c['mode']==='selected'&&in_array($id,$c['ids'],true)));
}
function ace_mf_normalize($name){
    $key=strtolower(preg_replace('/[^a-z0-9]/i','',(string)$name));
    return preg_replace('/[0-9]+$/','',preg_replace('/^mf(?:input)?/','',$key));
}
function ace_mf_sensitive($key){
    return preg_match('/password|passwd|passcode|secret|token|nonce|captcha|creditcard|cardnumber|payment|cvv|cvc|iban|bankaccount|signature|upload|attachment|file|medical|diagnosis|passport|ssn|^pin$|^otp$/',$key);
}
// Repair the schema before MetForm renders and registers its controls.
function ace_mf_unique_names($tree){
    $used=[];$groups=[];$changed=0;
    $walk=function($nodes)use(&$walk,&$used,&$groups){
        foreach($nodes as $node){
            if(!is_object($node))continue;
            $type=$node->widgetType??'';
            $name=$node->settings->mf_input_name??$type;
            if(is_string($name)&&$name!==''){
                $used[$name]=true;
                if(in_array($type,['mf-text','mf-textarea','mf-email','mf-telephone','mf-number','mf-url'],true)
                    &&preg_match('/^[a-zA-Z][a-zA-Z0-9_-]*$/D',$name)){
                    $groups[$name][]=$node;
                }
            }
            if(is_array($node->elements??null))$walk($node->elements);
        }
    };
    $walk($tree);
    foreach($groups as $name=>$nodes){
        if(count($nodes)<2)continue;
        foreach(array_slice($nodes,1) as $node){
            $suffix=sanitize_key($node->id??'')?:'field';
            $base=$name.'-ace-'.$suffix;
            $key=$base;
            for($i=2;isset($used[$key]);$i++)$key=$base.'-'.$i;
            if(!is_object($node->settings??null)){
                if(!empty($node->settings))continue;
                $node->settings=new stdClass();
            }
            $node->settings->mf_input_name=$key;
            $used[$key]=true;
            $changed++;
        }
    }
    return $changed;
}

function ace_mf_repair($id,$c){
    static $busy=false;
    if($busy||empty($c['repair_names'])||empty($c['auto_answers'])||!ace_mf_enabled($id,$c)
        ||get_post_type($id)!=='metform-form'||get_post_status($id)!=='publish'||!current_user_can('edit_post',$id))return 0;
    $raw=get_post_meta($id,'_elementor_data',true);
    if(!is_string($raw)||!is_array($tree=json_decode($raw)))return 0;
    $count=ace_mf_unique_names($tree);
    if(!$count)return 0;
    $json=wp_json_encode($tree,JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE);
    if(!$json)return -1;
    $busy=true;
    try{
        if(!update_post_meta($id,'_ace_mf_before_repair',wp_slash($raw))
            &&get_post_meta($id,'_ace_mf_before_repair',true)!==$raw)return -1;
        if(!update_post_meta($id,'_elementor_data',wp_slash($json),$raw))return -1;
        delete_post_meta($id,'_elementor_element_cache');
        clean_post_cache($id);
        return $count;
    }finally{$busy=false;}
}

function ace_mf_check_saved_form($meta_id,$id,$key){
    if($key!=='_elementor_data'||get_post_type($id)!=='metform-form')return;
    ace_mf_repair((int)$id,ace_mf_config());
}
add_action('updated_post_meta','ace_mf_check_saved_form',20,3);
add_action('added_post_meta','ace_mf_check_saved_form',20,3);
add_action('transition_post_status',function($new,$old,$post){
    if($new==='publish'&&$old!=='publish'&&$post->post_type==='metform-form')ace_mf_repair((int)$post->ID,ace_mf_config());
},20,3);

// Learn only form structure from a logged-in administrator's public page view.
// No visitor script, answers, cookies or uploaded files are collected.
add_action('wp_footer',function(){
    if(!current_user_can('manage_options')||empty(ace_mf_config()['key']))return;
    $args=wp_json_encode([admin_url('admin-ajax.php'),wp_create_nonce('ace_mf_labels')],JSON_HEX_TAG);
    echo '<script>(function(url,nonce){';
    echo <<<'JS'
const sent=new Map();
function inspect(){
    const forms=new Map();
    for(const el of document.querySelectorAll('input[id^="mfb-"],textarea[id^="mfb-"],select[id^="mfb-"]')){
        const id=el.id.match(/^mfb-(\d+)-/);
        if(!id||!el.name||!el.getClientRects().length||! /^(text|email|tel|url|number|date|time|textarea|select-one|select-multiple|radio|checkbox)$/.test(el.type))continue;
        const name=el.name.replace(/\[\]$/,'');
        let label=el.closest('fieldset')?.querySelector('legend')?.textContent;
        if(!/^(radio|checkbox)$/.test(el.type))label='';
        label=label||el.labels?.[0]?.textContent||el.getAttribute('aria-label');
        for(let parent=el.parentElement,i=0;!label&&parent&&i<4;i++,parent=parent.parentElement){
            if(parent.querySelectorAll('input:not([type=hidden]),select,textarea').length>1)break;
            label=parent.querySelector('label')?.textContent;
        }
        if(!label&&/^mf-(?:full-name|firstname|lastname|company|company-name|email|telephone|phone|service|textarea)$/.test(name)){
            label=name.slice(3).replace(/-/g,' ').replace(/^firstname$/,'first name').replace(/^lastname$/,'last name').replace(/^textarea$/,'message').replace(/\b[a-z]/g,c=>c.toUpperCase());
        }
        if(!label)continue;
        if(!forms.has(id[1]))forms.set(id[1],new Map());
        forms.get(id[1]).set(name,{name,label:label.trim().replace(/\s*\*$/,'').trim(),type:el.type});
    }
    for(const [id,fields] of forms){
        const schema=JSON.stringify([...fields.values()]);
        if(sent.get(id)===schema)continue;
        sent.set(id,schema);
        fetch(url,{method:'POST',body:new URLSearchParams({action:'ace_mf_labels',nonce,id,schema})}).catch(()=>sent.delete(id));
    }
}
inspect();
let timer;
const watcher=new MutationObserver(()=>{clearTimeout(timer);timer=setTimeout(inspect,300)});
watcher.observe(document.body,{childList:true,subtree:true});
setTimeout(()=>{watcher.disconnect();inspect()},30000);
JS;
    echo '})(...'.$args.');</script>';
},99);
add_action('wp_ajax_ace_mf_labels',function(){
    check_ajax_referer('ace_mf_labels','nonce');
    $id=absint($_POST['id']??0);
    if(!current_user_can('manage_options')||!ace_mf_enabled($id,ace_mf_config())
        ||get_post_type($id)!=='metform-form'||get_post_status($id)!=='publish')wp_send_json_error(null,403);
    $rows=json_decode(wp_unslash($_POST['schema']??''),true);
    if(!is_array($rows)||count($rows)>150)wp_send_json_error(null,400);
    $fields=[];
    foreach($rows as $row){
        if(!is_array($row)||!is_string($row['name']??null)||!is_string($row['label']??null))continue;
        $kind=$row['type']??'';
        if(!in_array($kind,['text','email','tel','url','number','date','time','textarea','select-one','select-multiple','radio','checkbox'],true))continue;
        if(strpos($kind,'select-')===0)$kind='select';
        $name=sanitize_text_field($row['name']);
        $label=sanitize_text_field($row['label']);
        if($label===''||$name===''||strlen($name)>150)continue;
        $fields[]=['widgetType'=>'mf-'.$kind,'settings'=>['mf_input_name'=>$name,'mf_input_label'=>$label]];
    }
    if($fields)update_post_meta($id,'_ace_visible_fields',wp_slash(['modified'=>get_post_field('post_modified_gmt',$id),'fields'=>$fields]));
    wp_send_json_success();
});

// Native builder forms can store their field tree separately from Elementor.
function ace_mf_builder_fields($id){
    $content=get_post_field('post_content',$id,'raw');
    $sources=[$content];
    if(is_string($content)&&has_blocks($content))$sources[]=parse_blocks($content);
    foreach(get_post_custom_keys($id)?:[] as $meta){
        if(preg_match('/(?:metform|mfb|mf_|form_data|form_builder)/i',$meta)
            &&!preg_match('/mail|integration|credential|notification|webhook|backup/i',$meta)){
            $sources[]=get_post_meta($id,$meta,true);
        }
    }
    $fields=[];
    $visit=function($node,$depth=0)use(&$visit,&$fields){
        if($depth>32||count($fields)>=150)return;
        if(is_string($node)&&in_array(substr(ltrim($node),0,1),['[','{'],true))$node=json_decode($node,true);
        if(!is_array($node))return;
        $props=$node;
        foreach(['data','settings','attrs','attributes','props','field','config'] as $group){
            if(is_array($node[$group]??null))$props=$node[$group]+$props;
        }
        $name=$props['mf_input_name']??$props['fieldName']??$props['inputName']??$props['field_name']??$props['name']??'';
        $label=$props['mf_input_label']??$props['fieldLabel']??$props['inputLabel']??$props['field_label']??$props['label']??'';
        $type=$props['fieldType']??$props['inputType']??$props['type']??$props['widgetType']??'';
        if(is_string($name)&&is_string($label)&&is_string($type)&&$name!==''&&$label!==''
            &&!ace_mf_sensitive(ace_mf_normalize($type))){
            $kind=preg_replace('/^(?:mfb?|input)[_-]/i','',$type);
            if(!preg_match('/^(?:text|email|firstname|lastname|name|tel|phone|textarea|select|checkbox|radio|number|date|time|url|address|multi-select)$/i',$kind)
                &&in_array($kind,['','field','input','element'],true)&&strpos($name,'mf-')===0)$kind=substr($name,3);
            // Strip a repeat suffix from the control type only. Keep each exact submission key.
            $kind=preg_replace('/[-_]\d+$/','',$kind);
            $fields[]=['widgetType'=>'mf-'.strtolower($kind),'settings'=>['mf_input_name'=>$name,'mf_input_label'=>$label]];
        }
        foreach($node as $key=>$child){
            if(is_array($child)||in_array($key,['fields','elements','children','content','formData'],true))$visit($child,$depth+1);
        }
    };
    foreach($sources as $source)$visit($source);
    return $fields;
}
function ace_mf_detect($id,$builder=false){
    if($builder==='visible'){
        $cache=get_post_meta($id,'_ace_visible_fields',true);
        $tree=is_array($cache)&&($cache['modified']??null)===get_post_field('post_modified_gmt',$id)?($cache['fields']??[]):[];
    }else $tree=$builder?ace_mf_builder_fields($id):get_post_meta($id,'_elementor_data',true);
    if(is_string($tree))$tree=json_decode($tree,true);
    if(!is_array($tree))$tree=[];
    $tree=array_reverse($tree);
    $labels=[];
    while($tree){
        $node=array_pop($tree);
        if(!is_array($node))continue;
        if(is_array($node['elements']??null)){
            foreach(array_reverse($node['elements']) as $child)$tree[]=$child;
        }
        $type=$node['widgetType']??'';
        if(!preg_match('/^mf-(text|name|firstname|lastname|text-input|first-name|last-name|email|tel|telephone|phone|number|textarea|select|multi-select|checkbox|radio|date|time|url|dropdown|country|address|switch|range|rating|list|date-picker|time-picker|terms-and-conditions|acceptance|gdpr-consent|consent|toggle|color-picker|multiple-select|multi-checkbox|yes-no|repeater|star-rating|image-select|input-text|input-email|input-telephone)$/',$type))continue;
        $settings=$node['settings']??[];
        $raw=$settings['mf_input_name']??$type;
        if(!is_string($raw)||$raw===''||ace_mf_sensitive(ace_mf_normalize($raw)))continue;
        $label=$raw;
        foreach(['mf_input_label','mf_label','mf_input_label_text','mf_input_placeholder','mf_input_title','label','placeholder'] as $field){
            $caption=$settings[$field]??'';
            if(!is_string($caption))continue;
            $caption=trim(html_entity_decode(wp_strip_all_tags($caption),ENT_QUOTES,'UTF-8'));
            if(in_array(ace_mf_normalize($caption),['','text','textfield','input','textinput','label','default'],true))continue;
            $label=$caption;
            break;
        }
        $check=ace_mf_normalize($label);
        if(preg_match('/^licen[cs]es(?:or|and)certifications$/',$check))$check='certifications';
        if(ace_mf_sensitive($check)||preg_match('/birth|health|religion|race|gender|insurance|nationality|ethnicity|taxid|licen[cs]e|socialsecurity|socialinsurance|^sin$/',$check))continue;
        $labels[$raw]=wp_html_excerpt($label,80);
    }
    if($builder)return $labels;
    return ace_mf_detect($id,'visible')+$labels+ace_mf_detect($id,true);
}
function ace_mf_label_key($label){
    return preg_replace('/^(?:please)?(?:enter|type|provide|select|choose)?(?:your)?/','',ace_mf_normalize($label));
}
function ace_mf_answer($value,$depth=0){
    if($depth>6)return '';
    if(is_bool($value))return $value?'Yes':'No';
    if(is_scalar($value))return sanitize_textarea_field((string)$value);
    if(!is_array($value))return '';
    $lines=[];
    foreach($value as $key=>$part){
        $check=ace_mf_normalize($key);
        if(ace_mf_sensitive($check)||preg_match('/tmpname|birth|health|socialsecurity|taxid|insurance|^sin$/',$check))continue;
        $text=ace_mf_answer($part,$depth+1);
        if($text!=='')$lines[]=(is_numeric($key)?'':sanitize_text_field($key).': ').$text;
    }
    return implode("\n",$lines);
}
function ace_mf_map($id,$data,$c){
    $submitted=$data;
    $available=[];
    foreach(['mf-name','mf-full-name','name','full-name'] as $group){
        if(!isset($data[$group])||!is_array($data[$group]))continue;
        foreach($data[$group] as $part=>$value){
            $part=ace_mf_normalize($part);
            if(in_array($part,['first','firstname','last','lastname','surname'],true)&&is_scalar($value)){
                $target=in_array($part,['first','firstname'],true)?'first-name':'last-name';
                $data[$target]=$data[$target]??$value;
            }
        }
    }
    foreach($data as $raw=>$value){
        $key=ace_mf_normalize($raw);
        if(!$key||ace_mf_sensitive($key))continue;
        if(is_array($value)){
            // Accept simple checkbox selections, never nested upload objects.
            if(array_keys($value)!==range(0,count($value)-1)||count($value)>20||array_filter($value,'is_array'))continue;
            $value=implode(', ',array_filter($value,'is_scalar'));
        }
        if(!is_scalar($value))continue;
        $value=sanitize_textarea_field((string)$value);
        if($value!=='')$available[$raw]=[$key,$value];
    }
    $lead=[];$nameKey='';$used=[];
    foreach(ace_mf_fields() as $field=>$default){
        $lead[$field]='';
        $override=$c['overrides'][$id][$field]??'';
        if($override==='-')continue;
        $aliases=explode(',',$override!==''?$override:$c[$field]);
        foreach($aliases as $alias){
            $alias=trim($alias);
            if($alias==='')continue;
            $wanted=ace_mf_normalize($alias);
            $candidates=isset($available[$alias])?[$alias=>$available[$alias]]:($override!==''?[]:$available);
            foreach($candidates as $candidateKey=>[$key,$value]){
                if($key!==$wanted)continue;
                if($field==='email'&&!is_email($value))continue;
                if($field==='name')$nameKey=$key;
                $used[$candidateKey]=true;
                $lead[$field]=$field==='message'?$value:wp_html_excerpt($value,250);
                break 2;
            }
        }
    }
    $labels=ace_mf_detect($id);
    foreach(ace_mf_fields() as $field=>$default){
        if($lead[$field]!==''||$c[$field]===''||($c['overrides'][$id][$field]??'')!=='')continue;
        $aliases=array_map('ace_mf_label_key',explode(',',$c[$field]));
        $matches=[];
        foreach($labels as $raw=>$caption){
            if(!isset($available[$raw])||isset($used[$raw]))continue;
            $key=ace_mf_label_key($caption);
            if($key!==''&&in_array($key,$aliases,true))$matches[$raw]=$key;
        }
        if(count($matches)!==1)continue;
        $raw=key($matches);
        $value=$available[$raw][1];
        if($field==='email'&&!is_email($value))continue;
        if($field==='name')$nameKey=$matches[$raw];
        $lead[$field]=$field==='message'?$value:wp_html_excerpt($value,250);
        $used[$raw]=true;
    }
    $last=$lead['surname'];
    if($last!==''&&!in_array($nameKey,['fullname','yourname','customername','contactname'],true)
        &&!preg_match('/(?:^|\s)'.preg_quote($last,'/').'$/iu',$lead['name'])){
        $lead['name']=trim($lead['name'].' '.$last);
    }
    unset($lead['surname']);
    foreach(ace_mf_extras() as $field=>$label){
        if($lead[$field]!=='')$lead['extra'][$label]=$lead[$field];
        unset($lead[$field]);
    }
    // Keep published labels. Some MetForm builders omit individual controls
    // from Elementor data. Only fill known scalar enquiry keys in automatic mode.
    if(!empty($c['auto_answers'])){
        $standard=[
            'mf-full-name'=>'Full Name','mf-firstname'=>'First Name','mf-lastname'=>'Last Name',
            'mf-company'=>'Company','mf-company-name'=>'Company Name','mf-email'=>'Email',
            'mf-telephone'=>'Phone','mf-phone'=>'Phone','mf-service'=>'Service','mf-textarea'=>'Message'
        ];
        // MetForm stores some answers in a different order from the rendered controls.
        // Preserve the detected form order and append only unknown standard fields.
        foreach($submitted as $raw=>$value){
            if(!isset($labels[$raw])&&isset($standard[$raw])&&is_scalar($value)&&trim((string)$value)!==''){
                $labels[$raw]=$standard[$raw];
            }
        }
        $answers=[];
        foreach($labels as $raw=>$caption){
            $key=preg_replace('/\[\]$/','',$raw);
            $value=$submitted[$raw]??$submitted[$key]??$submitted[$key.'[]']??null;
            $text=ace_mf_answer($value);
            if($text==='')continue;
            $label=$caption;
            for($n=2;isset($answers[$label]);$n++)$label=$caption.' ('.$n.')';
            $answers[$label]=$text;
        }
        if($answers){
            foreach($lead['extra']??[] as $caption=>$text){
                if(!in_array($text,$answers,true)&&!isset($answers[$caption]))$answers[$caption]=$text;
            }
            $lead['extra']=$answers;
            $lead['form_answers']=true;
        }
        return $lead;
    }
    // Manual selection for sites that prefer limited capture.
    foreach($c['additional'][$id]??[] as $raw){
        if(isset($used[$raw])||!isset($available[$raw],$labels[$raw]))continue;
        $label=$labels[$raw];
        $base=$label;
        for($i=2;isset($lead['extra'][$label]);$i++)$label=$base.' ('.$i.')';
        $lead['extra'][$label]=$available[$raw][1];
    }
    return $lead;
}
function ace_mf_source(){
    $base=home_url('/');
    $ref=wp_parse_url(wp_get_referer()?:'');
    $site=wp_parse_url($base);
    if(empty($ref['host'])||strcasecmp($ref['host'],$site['host'])!==0)return $base;
    $path=$ref['path']??'/';
    if(strpos($path,'/wp-admin/')!==false||strpos($path,'/wp-json/')!==false)return $base;
    return esc_url_raw($site['scheme'].'://'.$site['host'].(isset($site['port'])?':'.$site['port']:'').'/'.ltrim($path,'/'));
}
add_action('admin_menu',function(){
    add_options_page('AceWebPro Leads','AceWebPro Leads','manage_options','ace-mf','ace_mf_settings');
});
// Explicit admin replay uses only this published form's stored answers.
function ace_mf_import_entry($entry,$c){
    if(!$entry||get_post_type($entry)!=='metform-entry'||in_array(get_post_status($entry),['trash','auto-draft'],true))return false;
    $id=(int)get_post_meta($entry,'metform_entries__form_id',true);
    if(!ace_mf_enabled($id,$c)||get_post_type($id)!=='metform-form'||get_post_status($id)!=='publish')return false;
    $data=get_post_meta($entry,'metform_entries__form_data',true);
    if(is_string($data))$data=json_decode($data,true);
    $stamp=(int)get_post_time('U',true,$entry);
    if(!$stamp||!is_array($data)||!$data)return false;
    foreach(array_keys($data) as $field){
        if(preg_match('/password|passwd|passcode|creditcard|cardnumber|cvv|cvc|bankaccount|^otp$/',ace_mf_normalize($field)))return false;
    }
    $event='saved-'.substr(hash('sha256',home_url('/').'|'.$id.'|'.$entry),0,36);
    $lead=ace_mf_map($id,$data,$c)+['plugin'=>'MetForm','form_id'=>$id,'event'=>$event,
        'saved_stamp'=>$stamp,'stamp'=>time(),'form'=>get_the_title($id).' #'.$id,'source'=>home_url('/')];
    return ace_mf_send($lead,3,hash('sha256',$c['key']));
}
function ace_mf_settings(){
    if(!current_user_can('manage_options'))return;
    $c=ace_mf_config();
    $forms=get_posts(['post_type'=>'metform-form','post_status'=>'publish','numberposts'=>-1,'orderby'=>'title','order'=>'ASC']);
    if(isset($_POST['ace_mf_save'])){
        check_admin_referer('ace_mf_settings');
        $post=wp_unslash($_POST);
        $key=trim(sanitize_text_field($post['ace_key']??''));
        if(empty($post['ace_complete'])||($key!==''&&!preg_match('/^[a-f0-9]{64}$/D',$key))){
            echo '<div class="notice notice-error"><p>Incomplete settings or invalid key. No changes saved.</p></div>';
        }else{
            if($key!=='')$c['key']=$key;
            $c['version']=3;
            $c['auto_answers']=!empty($post['auto_answers']);
            $c['repair_names']=$c['auto_answers']&&!empty($post['repair_names']);
            $c['mode']=in_array($post['mode']??'',['all','selected','off'],true)?$post['mode']:'off';
            foreach(ace_mf_fields() as $field=>$default)$c[$field]=sanitize_text_field($post['ace_'.$field]??'');
            foreach($forms as $form){
                $id=(int)$form->ID;
                if(!isset($post['policy'][$id]))continue;
                foreach(['ids','exclude'] as $list)$c[$list]=array_values(array_diff($c[$list],[$id]));
                if($post['policy'][$id]==='include')$c['ids'][]=$id;
                if($post['policy'][$id]==='exclude')$c['exclude'][]=$id;
                $allowed=ace_mf_detect($id);
                $selected=array_map('sanitize_text_field',(array)($post['additional'][$id]??[]));
                $c['additional'][$id]=array_values(array_intersect($selected,array_keys($allowed)));
                unset($c['overrides'][$id]);
                foreach(ace_mf_fields() as $field=>$default){
                    $v=trim(sanitize_text_field($post['map'][$id][$field]??''));
                    if($v!=='')$c['overrides'][$id][$field]=$v;
                }
            }
            update_option('ace_mf_config',$c,false);
            if($c['repair_names']){
                $total=0;
                foreach($forms as $form){
                    $result=ace_mf_repair((int)$form->ID,$c);
                    if($result<0)echo '<div class="notice notice-error"><p>Could not repair form #'.(int)$form->ID.'</p></div>';
                    else $total+=$result;
                }
                echo '<div class="notice notice-info"><p>Duplicate fields renamed: '.$total.'. Purge page caches and test changed forms.</p></div>';
            }
            echo '<div class="notice notice-success"><p>Settings saved.</p></div>';
        }
    }
    if(isset($_POST['ace_import_entry'])){
        check_admin_referer('ace_import_entry');
        $ok=ace_mf_import_entry(absint($_POST['entry_id']??0),$c);
        echo $ok?'<div class="notice notice-success"><p>Saved entry synced. Check its original date in the dashboard.</p></div>'
            :'<div class="notice notice-error"><p>Could not sync. Check the entry ID, enabled forms, dashboard version and connection.</p></div>';
    }
    echo '<div class="wrap"><h1>AceWebPro Leads</h1><h2>Sync saved MetForm entry</h2>
        <form method="post"><label>Entry ID <input type="number" name="entry_id" min="1" required list="ace-recent"></label>
        <datalist id="ace-recent">';
    foreach(get_posts(['post_type'=>'metform-entry','post_status'=>'any','numberposts'=>30]) as $recent){
        $fid=(int)get_post_meta($recent->ID,'metform_entries__form_id',true);
        if(ace_mf_enabled($fid,$c))echo '<option value="'.(int)$recent->ID.'">Form #'.$fid.' · '.esc_html($recent->post_date).'</option>';
    }
    echo '</datalist>';
    wp_nonce_field('ace_import_entry');
    submit_button('Sync saved entry','secondary','ace_import_entry',false);
    echo '<p>Select a recent entry or enter its WordPress entry ID, not the form ID. Uses saved capture settings. No notification email is sent.</p></form>';
    echo '<p>Last delivery: '.esc_html(get_option('ace_mf_delivery','None yet')).'</p><form method="post">';
    wp_nonce_field('ace_mf_settings');
    echo '<p><label>Company key '.(empty($c['key'])?'(required)':'(saved, leave blank to keep)').'<br><input class="regular-text" type="password" autocomplete="new-password" name="ace_key"></label></p>';
    echo '<h2>MetForm coverage</h2><select name="mode" aria-label="Form coverage">';
    foreach(['all'=>'All current and future forms except excluded','selected'=>'Only forms marked Include','off'=>'Pause delivery'] as $mode=>$label){
        echo '<option value="'.$mode.'" '.selected($c['mode'],$mode,false).'>'.$label.'</option>';
    }
    echo '</select><p>Only send authorised enquiries to workspace.acewebpro.com. Exclude login, payment, medical and other sensitive forms before enabling all forms. Free text can contain private information.</p>';
    echo '<p><label><input type="checkbox" name="auto_answers" value="1" '.checked($c['auto_answers'],true,false).'> <strong>Automatically capture all supported enquiry fields</strong></label><br>Prefers saved MetForm entries and fills missing answers from the submission. Uses the form labels and order, including new questions. Overrides manual additional field selections. Turn off to select individual questions. Exclude sensitive forms.</p>';
    echo '<p><label><input type="checkbox" name="repair_names" value="1" '.checked(!empty($c['repair_names']),true,false).'> <strong>Repair duplicate field names automatically</strong></label><br>Requires automatic capture. Saving changes enabled published forms and checks future saves. Later duplicate text, textarea, email, telephone, number and URL inputs receive unique names. Review custom mail tags, conditional rules and integrations. The latest pre-repair layout is saved in _ace_mf_before_repair. Disabling stops future repairs and keeps existing changes.</p>';
    if(!$forms)echo '<p>No published forms detected. Check that MetForm is active and publish an enquiry form.</p>';
    echo '<table class="widefat striped"><thead><tr><th>Published form</th><th>Coverage</th><th>Field mapping</th></tr></thead><tbody>';
    foreach($forms as $form){
        $id=(int)$form->ID;
        $policy=in_array($id,$c['exclude'],true)?'exclude':(in_array($id,$c['ids'],true)?'include':'default');
        echo '<tr><td>'.esc_html($form->post_title).' #'.$id.'</td><td><select name="policy['.$id.']">';
        foreach(['default'=>'Follow site setting','include'=>'Include','exclude'=>'Exclude'] as $value=>$label){
            echo '<option value="'.$value.'" '.selected($policy,$value,false).'>'.$label.'</option>';
        }
        echo '</select></td><td><details><summary>'.(empty($c['overrides'][$id])?'Automatic':'Custom mapping').'</summary><p>Enter exact field names, separated by commas. Blank uses automatic mapping. A dash skips the field. Extra fields from City onward are optional. Map only enquiry details you are authorised to collect.</p>';
        foreach(ace_mf_fields() as $field=>$default){
            echo '<p><label>'.esc_html(ace_mf_extras()[$field]??ucfirst($field)).'<br><input name="map['.$id.']['.$field.']" value="'.esc_attr($c['overrides'][$id][$field]??'').'"></label></p>';
        }
        echo '</details><details><summary>Detected fields and manual selection</summary><p>Tick the extra answers to include in View Entry and Excel. Mapped answers appear only once. Do not select sensitive information.</p>';
        $detected=ace_mf_detect($id);
        echo '<p>'.count($detected).' supported fields detected. If labels are missing, open the public form while logged in as administrator, then refresh this page.</p>';
        if($detected)echo '<p><button type="button" class="button ace-mf-toggle">Select all supported fields</button></p>';
        foreach($detected as $raw=>$label){
            $checked=in_array((string)$raw,$c['additional'][$id]??[],true);
            echo '<p><label><input type="checkbox" name="additional['.$id.'][]" value="'.esc_attr($raw).'" '.checked($checked,true,false).'> '.esc_html($label).' <code>'.esc_html($raw).'</code></label></p>';
        }
        if(!$detected)echo '<p>No supported fields detected. Use custom mapping above.</p>';
        echo '</details></td></tr>';
    }
    echo '</tbody></table><details><summary>Site-wide field aliases</summary>Names are checked in order. Common prefixes, separators and numeric suffixes are ignored.';
    foreach(ace_mf_fields() as $field=>$default){
        echo '<p><label>'.esc_html(ace_mf_extras()[$field]??ucfirst($field)).'<br><input class="large-text" name="ace_'.$field.'" value="'.esc_attr($c[$field]).'"></label></p>';
    }
    echo '</details><input type="hidden" name="ace_complete" value="1">';
    submit_button('Save settings','primary','ace_mf_save');
    echo '</form></div>';
    echo '<script>
    document.querySelectorAll(".ace-mf-toggle").forEach(function(btn){
        const boxes=Array.from(btn.closest("details").querySelectorAll("input[type=checkbox]"));
        function updateLabel(){
            btn.textContent=boxes.some(function(input){return !input.checked;})?"Select all supported fields":"Clear selection";
        }
        boxes.forEach(function(input){input.addEventListener("change",updateLabel);});
        updateLabel();
        btn.addEventListener("click",function(){
            const select=boxes.some(function(input){return !input.checked;});
            boxes.forEach(function(input){input.checked=select;});
            updateLabel();
        });
    });
    </script>';
}
// Keep entry IDs local to each store operation, including nested submissions.
// Never query the newest entry: concurrent enquiries can belong to different people.
final class Ace_MF_Entry {
    private static $stack=[];
    public static function begin($form){
        self::$stack[]=['form'=>(int)$form,'ids'=>[],'entry'=>0];
    }
    public static function inserted($entry,$form){
        $i=count(self::$stack)-1;
        if($i>=0&&self::$stack[$i]['form']===(int)$form)self::$stack[$i]['entry']=(int)$entry;
    }
    // Older releases may only expose the WordPress metadata write.
    public static function added($mid,$post,$key){
        $i=count(self::$stack)-1;
        if($i>=0&&$key==='metform_entries__form_data')self::$stack[$i]['ids'][(int)$post]=true;
    }
    public static function finish($form,$submitted){
        $scope=array_pop(self::$stack);
        if(!$scope||$scope['form']!==(int)$form||!is_array($submitted))return $submitted;
        $entry=$scope['entry'];
        if(!$entry&&count($scope['ids'])===1)$entry=key($scope['ids']);
        if($entry<=0||get_post_type($entry)!=='metform-entry'
            ||(int)get_post_meta($entry,'metform_entries__form_id',true)!==(int)$form)return $submitted;
        $saved=get_post_meta($entry,'metform_entries__form_data',true);
        if(is_string($saved))$saved=json_decode($saved,true);
        if(!is_array($saved))return $submitted;
        foreach($saved as $key=>$value){
            if(!is_string($key)||$value===null||$value===[]||(is_string($value)&&trim($value)===''))continue;
            $submitted[$key]=$value;
        }
        return $submitted;
    }
}
add_action('metform_before_store_form_data',['Ace_MF_Entry','begin'],1,1);
add_action('added_post_meta',['Ace_MF_Entry','added'],10,3);
add_action('metform/entries/after_insert',['Ace_MF_Entry','inserted'],10,2);
add_action('metform_after_store_form_data',function($form_id,$data){
    $data=Ace_MF_Entry::finish($form_id,$data);
    $id=(int)$form_id;
    $c=ace_mf_config();
    if(!ace_mf_enabled($id,$c)||!is_array($data)||get_post_type($id)!=='metform-form'||get_post_status($id)!=='publish')return;
    // Skip credential and payment forms entirely, even when a contact field is present.
    foreach(array_keys($data) as $field){
        if(preg_match('/password|passwd|passcode|creditcard|cardnumber|cvv|cvc|bankaccount|^otp$/',ace_mf_normalize($field)))return;
    }
    $lead=ace_mf_map($id,$data,$c)+['plugin'=>'MetForm','form_id'=>$id,'event'=>wp_generate_uuid4(),'stamp'=>time(),
        'form'=>get_the_title($id).' #'.$id,'source'=>ace_mf_source()];
    if(!$lead['email']&&!$lead['phone']&&!$lead['message']&&empty($lead['extra'])){
        update_option('ace_mf_delivery','Check the contact field names.',false);
        return;
    }
    ace_mf_send($lead,0,hash('sha256',$c['key']));
},10,2);

function ace_mf_send($lead,$attempt,$fingerprint){
    $c=ace_mf_config();
    if(!ace_mf_enabled((int)$lead['form_id'],$c)||!hash_equals($fingerprint,hash('sha256',$c['key'])))return;
    $json=wp_json_encode($lead,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
    if(!$json||strlen($json)>65536){
        update_option('ace_mf_delivery','Entry too large. Review additional fields.',false);
        return;
    }
    $response=wp_remote_post('https://workspace.acewebpro.com/index.php?api&metform=1',[
        'headers'=>['Content-Type'=>'application/json','X-Ace-Lead'=>$c['key']],
        'body'=>$json,'timeout'=>5,'redirection'=>0
    ]);
    $ok=!is_wp_error($response)&&wp_remote_retrieve_response_code($response)===200
        &&!empty(json_decode(wp_remote_retrieve_body($response),true)['accepted']);
    if(isset($lead['saved_stamp']))return $ok&&!empty(json_decode(wp_remote_retrieve_body($response),true)['synced']);
    $status=$ok?(empty($lead['name'])?'Delivered without a name. Check Name mapping on form #'.(int)$lead['form_id'].'.':'Delivered'):'Failed. Check key, field names and dashboard.';
    if(!$ok&&$attempt<3&&wp_remote_retrieve_response_code($response)!==401){
        $args=[$lead,$attempt+1,$fingerprint];
        if(wp_schedule_single_event(time()+[120,900,3600][$attempt],'ace_mf_retry',$args))$status='Failed. Retry scheduled.';
    }
    update_option('ace_mf_delivery',$status.' '.gmdate('Y-m-d H:i').' UTC',false);
}
add_action('ace_mf_retry','ace_mf_send',10,3);
register_deactivation_hook(__FILE__,function(){wp_unschedule_hook('ace_mf_retry');});

