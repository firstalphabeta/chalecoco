# ChaleCoco site

Run locally by opening the folder in VS Code, installing the Live Server extension, and choosing **Open with Live Server** on `index.html`. The full-screen story supports scrolling, swiping, arrow keys, and a mobile navigation menu.

## Backend and admin setup (Google Sheets + Apps Script)

1. Open the Google Sheet that will store the site data and choose **Extensions > Apps Script**. Use a spreadsheet-bound Apps Script project.
2. Replace `Code.gs` with `apps-script/Code.gs`. The script creates the `Products`, `Visits`, `Settings`, and `Orders` tabs; when `Products` is first created, it seeds the four current products.
3. In Apps Script **Project Settings > Script properties**, add `ADMIN_PW` and set a strong password of your choice. There is no default password. Do not put it in project files or GitHub.
4. Deploy as a **Web app**, executing as yourself and allowing access to anyone. After editing `Code.gs`, update the existing deployment to a new version.
5. Keep the Apps Script URL in `main.js` and `admin.html` synchronized with the web app deployment. The public site reads products/settings with JSONP. The hosted admin sends password-protected form POSTs to Apps Script and receives responses through a `postMessage` bridge, avoiding browser CORS restrictions.
6. `ADMIN_ALLOWED_ORIGINS` in `Code.gs` must contain the exact website origin. It currently allows `https://firstalphabeta.github.io` and `http://127.0.0.1:4173` for local development. Update the list if the site domain or local port changes, then redeploy Apps Script.
7. Open `admin.html` on the hosted website and sign in with the password you set for `ADMIN_PW`. The password is sent only in the HTTPS POST body and is not saved in local storage.

The admin dashboard includes visit totals, unique browsing sessions, a 7-day trend, referrer hosts, WhatsApp clicks by product, product editing, contact/social links, and a manual order/sale log. Use **Sales analytics** to filter completed revenue by the last 7, 30, or 90 days, or all time. Only **Completed** orders count as revenue; **New** and **Confirmed** amounts are displayed separately as open pipeline, and cancelled orders are excluded. Enter an amount to include a record in revenue totals. The trend and item breakdown use completed records with an amount; average sale uses only those priced records. Profit is not shown because costs and expenses are not collected. Record WhatsApp orders manually because the site cannot see which conversations became sales. The web app URL is public configuration, not a password; the admin password stays in Script Properties and is never stored in the browser.

Analytics records page views and WhatsApp link clicks. It uses a temporary browser-session ID and stores only the referrer hostname (not the full URL); the analytics sheet does not store names, emails, or IP addresses. Google may process network information as part of normal service operation. Add an appropriate analytics/privacy notice to the live site. Counts begin after the API is configured and the updated Apps Script is deployed.

## Hosting

The static site can be hosted on GitHub Pages, Netlify, Vercel, or Cloudflare Pages. The Apps Script URL is public configuration; admin actions are password-protected by the backend. `admin.html` is not private merely because it has `noindex`. Change the default WhatsApp number in `main.js` if necessary.
