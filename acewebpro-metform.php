<?php
/**
 * Plugin Name: AceWebPro MetForm Leads
 * Description: Sends selected enquiry fields from approved MetForm forms to AceWebPro.
 * Version: 1.0.0
 * Requires PHP: 7.4
 */
defined('ABSPATH') || exit;

function ace_mf_fields(){
    return [
        'name'=>'mf-name,mf-full-name,name,full-name,mf-first-name,first-name',
        'surname'=>'mf-last-name,last-name',
        'email'=>'mf-email,email,your-email',
        'phone'=>'mf-phone,mf-telephone,phone,mobile,tel',
        'service'=>'mf-service,service,mf-subject,subject',
        'message'=>'mf-message,mf-textarea,message,your-message'
    ];
}
add_action('admin_menu',function(){
    add_options_page('AceWebPro Leads','AceWebPro Leads','manage_options','ace-mf','ace_mf_settings');
});
function ace_mf_settings(){
    if(!current_user_can('manage_options'))return;
    $c=get_option('ace_mf_config',[]);
    if(isset($_POST['ace_mf_save'])){
        check_admin_referer('ace_mf_settings');
        $key=trim(sanitize_text_field(wp_unslash($_POST['ace_key']??'')));
        $ids=wp_parse_id_list(wp_unslash($_POST['ace_ids']??''));
        if($key!==''&&!preg_match('/^[a-f0-9]{64}$/D',$key)){
            echo '<p>Invalid key. Settings unchanged.</p>';
        }else{
            if($key!=='')$c['key']=$key;
            $c['ids']=array_values(array_filter($ids));
            foreach(ace_mf_fields() as $field=>$default){
                $c[$field]=sanitize_text_field(wp_unslash($_POST['ace_'.$field]??''));
            }
            update_option('ace_mf_config',$c,false);
            echo '<p>Settings saved.</p>';
        }
    }
    echo '<div class="wrap"><h1>AceWebPro Leads</h1><p>Only include enquiry forms. Use the company key from workspace.acewebpro.com. Do not map passwords, payment details, medical information or uploads.</p>';
    echo '<p>Last delivery: '.esc_html(get_option('ace_mf_delivery','None yet')).'</p><form method="post">';
    wp_nonce_field('ace_mf_settings');
    echo '<p><label>Company key '.(empty($c['key'])?'(required)':'(saved, leave blank to keep)').'<br><input class="regular-text" type="password" autocomplete="new-password" name="ace_key"></label></p>';
    echo '<p><label>MetForm IDs (comma-separated, empty disables delivery)<br><input class="regular-text" name="ace_ids" value="'.esc_attr(implode(',',$c['ids']??[])).'"></label></p>';
    echo '<h2>Field names</h2><p>Enter MetForm field names in priority order, separated by commas. The first matching value is sent. Leave a row blank to skip it.</p>';
    foreach(ace_mf_fields() as $field=>$default){
        echo '<p><label>'.esc_html(ucfirst($field)).'<br><input class="large-text" name="ace_'.esc_attr($field).'" value="'.esc_attr($c[$field]??$default).'"></label></p>';
    }
    submit_button('Save settings','primary','ace_mf_save');
    echo '</form></div>';
}
add_action('metform_after_store_form_data',function($form_id,$data){
    $c=get_option('ace_mf_config',[]);
    if(empty($c['key'])||!in_array((int)$form_id,$c['ids']??[],true)||!is_array($data))return;
    $lead=['form_id'=>(int)$form_id,'event'=>wp_generate_uuid4(),'stamp'=>time(),'form'=>get_the_title($form_id).' #'.(int)$form_id,
        'source'=>home_url('/')];
    foreach(ace_mf_fields() as $field=>$default){
        $lead[$field]='';
        foreach(explode(',',$c[$field]??$default) as $name){
            $name=trim($name);
            if($name===''||!isset($data[$name])||!is_scalar($data[$name]))continue;
            $value=sanitize_textarea_field((string)$data[$name]);
            if($value!==''){$lead[$field]=wp_html_excerpt($value,$field==='message'?5000:250);break;}
        }
    }
    $lead['name']=trim($lead['name'].' '.$lead['surname']);
    unset($lead['surname']);
    if(!$lead['email']&&!$lead['phone']&&!$lead['message']){
        update_option('ace_mf_delivery','Check the contact field names.',false);
        return;
    }
    ace_mf_send($lead,0,hash('sha256',$c['key']));
},10,2);

function ace_mf_send($lead,$attempt,$fingerprint){
    $c=get_option('ace_mf_config',[]);
    if(empty($c['key'])||!in_array($lead['form_id'],$c['ids']??[],true)||!hash_equals($fingerprint,hash('sha256',$c['key'])))return;
    $response=wp_remote_post('https://workspace.acewebpro.com/index.php?api&metform=1',[
        'headers'=>['Content-Type'=>'application/json','X-Ace-Lead'=>$c['key']],
        'body'=>wp_json_encode($lead),'timeout'=>5,'redirection'=>0
    ]);
    $ok=!is_wp_error($response)&&wp_remote_retrieve_response_code($response)===200
        &&!empty(json_decode(wp_remote_retrieve_body($response),true)['accepted']);
    $status=$ok?'Delivered':'Failed. Check key, field names and dashboard.';
    if(!$ok&&$attempt<3&&wp_remote_retrieve_response_code($response)!==401){
        $args=[$lead,$attempt+1,$fingerprint];
        if(wp_schedule_single_event(time()+[120,900,3600][$attempt],'ace_mf_retry',$args))$status='Failed. Retry scheduled.';
    }
    update_option('ace_mf_delivery',$status.' '.gmdate('Y-m-d H:i').' UTC',false);
}
add_action('ace_mf_retry','ace_mf_send',10,3);
register_deactivation_hook(__FILE__,function(){wp_unschedule_hook('ace_mf_retry');});

