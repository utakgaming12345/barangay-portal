# Brgy. 4 Poblacion Portal – Python + MySQL

Frontend: your original HTML/CSS/JS (design unchanged) in `public/`.
Backend: Flask (`server.py`) + MySQL. Shared app and database helpers are in `portal/core.py`;
authentication, data API, and page routes are separated into `portal/auth_routes.py`,
`portal/state_routes.py`, and `portal/page_routes.py`. Tables are in `schema.sql`.

## 1. Set up MySQL
- XAMPP: open the XAMPP Control Panel and click **Start** next to MySQL (user `root`, empty password).
- MySQL Server + Workbench: note your root password.

Optional: in Workbench, open `schema.sql` (File > Open SQL Script) and click the lightning bolt.
The server also creates the database and tables automatically on first run.

## 2. Run
    pip install -r requirements.txt

Start Redis and RabbitMQ first. With Docker Desktop installed:

    docker compose up -d redis rabbitmq

Windows (Command Prompt):

    set DB_USER=root
    set DB_PASSWORD=your-mysql-password
    set ADMIN_PASSWORD=use-a-strong-12-character-passphrase
    set CACHE_ENABLED=1
    set REDIS_URL=redis://127.0.0.1:6379/0
    set RABBITMQ_URL=amqp://guest:guest@127.0.0.1:5672/%2F
    python server.py

PowerShell: use `$env:DB_USER="root"` etc. Mac/Linux: set the same environment variables before running `python3 server.py`.
Open http://localhost:5000. In a second terminal, start the background worker with `python worker.py`.

Settings (env vars): DB_HOST=127.0.0.1, DB_PORT=3306, DB_USER=root, DB_PASSWORD="", DB_NAME=barangay,
ADMIN_USERNAME=admin, ADMIN_PASSWORD (optional; at least 12 characters), REDIS_URL, RABBITMQ_URL,
CACHE_ENABLED=1, JWT_SECRET_KEY (recommended for deployments), SECURE_COOKIES=1 when using HTTPS, PORT=5000.
If `ADMIN_PASSWORD` is unset on first setup, the server generates a strong password and saves it to
`data/initial-admin-credentials.txt`; this file is ignored by Git. If an existing installation still
uses `admin`, startup rotates it and updates the same local credentials file.

To send OTPs by email, configure these variables for both the web app and the worker:

    OTP_DELIVERY_MODE=smtp
    SMTP_HOST=smtp.your-provider.example
    SMTP_PORT=587
    SMTP_USERNAME=your-provider-username
    SMTP_PASSWORD=your-provider-password
    SMTP_FROM_EMAIL=verified-sender@your-domain.example
    SMTP_FROM_NAME=Brgy. 4 Poblacion

The SMTP server must support STARTTLS on the configured port (587 by default). Keep credentials
in the hosting provider's secret/environment settings, never in source control. Verify the sender
domain with your email provider before sending. The approver contact must contain a valid email.
For Gmail or Google Workspace, use `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, and the full Gmail
address for both `SMTP_USERNAME` and `SMTP_FROM_EMAIL`. `SMTP_PASSWORD` must be a Google App Password,
not the account's normal password; Google requires 2-Step Verification to create one. Workspace
accounts may also require the administrator to permit SMTP access.
The default is `OTP_DELIVERY_MODE=smtp`; without valid SMTP settings, OTP requests fail explicitly
and are never switched to mock delivery. Mock delivery is available only when explicitly selected
for development/testing. Real delivery also requires Redis, RabbitMQ, and a running `python worker.py`.

## 3. See the data in MySQL Workbench
Connect to localhost:3306, open schema `barangay`, then right-click a table > Select Rows.
Tables: users, residents, officials, certificate_requests, businesses, business_documents,
announcements, announcement_views, account_verifications, audit_log, settings.

## Notes
- Passwords use bcrypt; existing Werkzeug hashes are upgraded on successful login. Authentication uses CSRF-protected JWT cookies.
- Redis caches MySQL table reads and invalidates them after writes. If Redis is down, ordinary reads fall back to MySQL with a server warning; OTP approvals fail closed.
- OTP approval codes are generated and verified on the server. Delivery can use the local mock outbox or authenticated SMTP via environment settings; mock delivery is for demos only.
- RabbitMQ handles OTP delivery jobs. Failed jobs retry up to three times, then enter `barangay.otp.dlq`. Run one worker with `python worker.py`; in mock mode it removes expired codes from the local outbox.
- Residents only see/modify their own requests and ID photo; only the admin verifies accounts and approves requests. The server validates OTP grants and writes audit events.
- The insecure default `admin/admin` is never created. Existing accounts with older password hashes are migrated after successful login.
- ID photos / business documents are stored in the database. If uploads fail with "packet too large", set `max_allowed_packet=64M` in my.ini / my.cnf (MySQL 5.7 / XAMPP default is small).
- `public/styles.css` references `town-silhouette.png`, which wasn't in your upload. Add it to `public/`.

## 4. Run automated tests

    python -m unittest discover -s tests -v
