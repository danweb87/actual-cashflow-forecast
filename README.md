# Actual Cashflow Forecast

A self-hosted, mobile-friendly **Cashflow Forecast, Variable Budget Simulator & Loan Amortization Dashboard** built as a read-only companion app for [Actual Budget](https://actualbudget.org/).

> **Read-Only by Design:** This application interacts with your Actual Budget server exclusively through the official `@actual-app/api` read methods. It **never** modifies, creates, or deletes transactions, budgets, or accounts inside your Actual Budget database. All simulation parameters are stored locally in `data/settings.json`.

---

## Key Features

- **Multi-Month Cashflow Trajectory:** Combines live account balances and recurring scheduled transactions from Actual Budget with customizable daily variable spending burn rates.
- **Configurable Variable Budget Sliders:** Pick any subset of your Actual Budget categories (pre-filled with your current month's remaining balance) and add custom variable categories (e.g., buffers or unplanned expenses).
- **Flexible Bonus / Recurring Income Simulator:** Model one-time, monthly, quarterly, semi-annual, or annual payouts alongside your regular scheduled salary.
- **Credit Card Auto-Settlement:** Automatically simulates month-end credit card balance settlement from your primary checking account.
- **Loan Amortization & Payoff Forecaster:** Select any loan account from Actual and configure interest rate (`% p.a.`), monthly payment, and payment day to project principal vs. interest split and remaining debt at any future target date.
- **Bilingual & Multi-Currency:** Instant UI toggle between **English (EN)** and **German (DE)** as well as **EUR, USD, CHF, and GBP**.
- **Installable PWA:** Responsive mobile layout designed for smartphones and desktop browsers with server-side settings synchronization across devices.

---

## Quick Start with Docker Compose

1. Create a directory and download `docker-compose.yml` and `.env.example`:
   ```bash
   mkdir actual-cashflow-forecast && cd actual-cashflow-forecast
   curl -O https://raw.githubusercontent.com/danweb87/actual-cashflow-forecast/main/docker-compose.yml
   curl -o .env https://raw.githubusercontent.com/danweb87/actual-cashflow-forecast/main/.env.example
   ```

2. Edit `.env` with your Actual Budget details:
   - `ACTUAL_URL`: Internal or external URL of your Actual Budget server (e.g. `http://actual-server:5006` or `https://actual.example.com`).
   - `ACTUAL_PASSWORD`: Your Actual Budget server password.
   - `ACTUAL_SYNC_ID`: Found in Actual Budget under **Settings → Show advanced settings → Sync ID**.
   - `ACTUAL_ENCRYPTION_PASSWORD`: *(Optional)* Required only if End-to-End Encryption is enabled for your budget file.
   - `DASHBOARD_PASSWORD`: Set a strong password to protect the dashboard login.

3. Start the container:
   ```bash
   docker compose up -d --build
   ```

---

## Security Recommendations

- Always set `DASHBOARD_PASSWORD` when exposing the dashboard beyond localhost.
- Place the container behind a TLS-terminating reverse proxy (e.g., Nginx Proxy Manager, Caddy, Traefik) so session cookies are transmitted exclusively over HTTPS (`Secure` flag is enabled automatically when `X-Forwarded-Proto: https` is present).

---

## License

MIT License — see [LICENSE](LICENSE) for details.
