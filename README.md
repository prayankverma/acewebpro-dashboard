# AceWebPro
Open Preview.html with all folders intact to explore the 16 imported businesses. Preview edits reset on refresh. Keep this file and private/seed.json confidential.

For persistent use on Windows install PHP 8.2 or newer with PDO SQLite on PATH, in C:\xampp\php, or in runtime beside Start.cmd. Double-click Start.cmd. Save the generated admin password on first launch. Open http://127.0.0.1:8765. Stop with Ctrl+C. The local database is %LOCALAPPDATA%\AceWebPro\ace.sqlite. Stop the server before copying this file for backup. To restore, stop the server and replace the database with a backup after preserving the current file.

Only public/ is a web root. Never serve this project root or upload the preview. Start.cmd always selects SQLite. For a separate MySQL installation set ACE_MYSQL_DSN (mysql:host=localhost;dbname=YOUR_EMPTY_DB;charset=utf8mb4), ACE_USER and ACE_PASSWORD in both PHP environments. Use a dedicated empty database with InnoDB. From this folder run php public/index.php setup once. Serve public/ via HTTPS. Setup seeds the original spreadsheet snapshot once. It does not sync subsequent local changes or migrate a live installation.

Use Businesses > Edit to enter contact details and a next task. Website contains renewals. Use the dropdowns to update statuses. Reminders use manually recorded data. Export Excel before bulk edits. Reimport the exported template, retaining ID and revision. Deletion removes record history. Social accounts are unrecorded. Original website and current website can be edited independently.

## Hostinger domain sync
Rotate any exposed token before use. Never place it in the HTML, source tree, a URL or a scheduled command. This connector sends only GET requests to the Hostinger portfolio endpoint. It does not change DNS, purchase domains or renew services. The token itself may have broader permissions.

Windows setup
1. Install PHP 8.2+ with PDO SQLite, cURL and a valid CA certificate bundle. Keep the project outside any public web directory.
2. Run Connect-Hostinger.cmd and enter a fresh token in the hidden prompt. Windows encrypts it for the current user in %LOCALAPPDATA%\AceWebPro\hostinger.dpapi. Close and restart Start.cmd after changes.
3. Sign in at http://127.0.0.1:8765. Under Settings choose Test connection, then Sync now. Testing does not replace your last snapshot. Open Domains & Hosting and expand the portfolio to review unmatched domains.
4. Enable daily sync for automatic checks at login and hourly while the dashboard is visible. A new request is due after 24 hours. For unattended runs schedule php public/index.php sync once daily with the same database settings and ACE_HOSTINGER_TOKEN in the process environment. The CLI does not load the Windows encrypted file by itself. Use only one scheduling method.
5. To disconnect locally stop PHP, remove hostinger.dpapi, unset any ACE_HOSTINGER_TOKEN override and restart. Revoke the token in Hostinger. The last successful snapshot remains in the database until replaced.

Hosting setup
Serve only public/ via HTTPS. Configure ACE_HOSTINGER_TOKEN in the PHP server environment, with no public diagnostic or phpinfo pages. Enable cURL, set the database variables described above, and allow creation of ace_portfolio. Back up your existing database before updating. The dashboard stores only the latest domain names, statuses and expiry dates, never the token. Test on staging before deployment.

The website tracker URL takes priority over the original business URL. Matching ignores case, www and paths. Other subdomains do not inherit a parent registration. The cache provides the expiry date for the table and reminder calculations, falling back to manual dates when unavailable. Excel exports keep the manually entered values. Registration status is separate from uptime. No hosting plan, billing, SSL, DNS or nameserver information is fetched.
Run php private/test-portfolio.php for offline parser and cache checks. No token is needed.

### Website Tracker performance scores

Deploy public/pagespeed.php, public/pagespeed.js and public/pagespeed.css with the updated application. Google PageSpeed Insights measures the public homepage for the Website Tracker URL, falling back to the business website. Paths, queries and fragments are excluded. The scores are Lighthouse lab results, not real-user metrics.

For reliable automated checks, enable PageSpeed Insights API in Google Cloud and restrict an API key to that API. Set ACE_PAGESPEED_KEY on the server or save the key as plain text in ace_private/config/pagespeed.secret outside public_html (local development uses private/config/pagespeed.secret). Never commit the key. Without a key, requests use shared quota.

The owner or an editor opening Website Tracker starts due checks. Viewers can see cached results. The server checks each homepage at most once per 24 hours automatically after success. Failed requests retain previous scores and become eligible for retry after an hour. Retest bypasses the daily interval with a one-minute cooldown.

For unattended checks, schedule this CLI command daily on Hostinger, replacing the example path with the absolute path to the deployed dashboard index.php.

    php /absolute/path/to/workspace/index.php pagespeed

The CLI needs PHP cURL, the dashboard database connection and write access to ace_private/pagespeed. It shares the web cache, so it skips fresh results. A nonzero exit code indicates one or more errors.
