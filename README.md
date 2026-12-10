# Actual Cashflow Forecast (v0.0.2)

> **👋 Hinweis zum Projekt / About this Project:**
> Dies ist ein reines privates Hobby-Projekt, das einfach aus Spaß an der Freude entstanden ist. Ich bin nur ein Amateur und habe das Dashboard mit viel Unterstützung durch KI (AI-assisted) entwickelt.
> **Jeder Tipp, Verbesserungsvorschlag oder Bug-Report wird aufmerksam gelesen — Hilfe und Pull Requests sind jederzeit herzlich willkommen!**
>
> *(English: This is a purely private hobby project built just for fun. I am just an amateur developer and built this with a lot of AI assistance. Every tip, bug report, or feedback is read — help and PRs are always welcome!)*

A self-hosted, mobile-friendly **Cashflow Forecast, Variable Budget Simulator & Loan Amortization Dashboard** built as a read-only companion app for [Actual Budget](https://actualbudget.org/).

> **Read-Only by Design:** This application interacts with your Actual Budget server exclusively through the official `@actual-app/api` read methods. It **never** modifies, creates, or deletes transactions, budgets, or accounts inside your Actual Budget database. All configuration and simulation parameters are stored locally in `data/`.

---

## Screenshots (Demo Mode)

| Desktop Dashboard & Forecast | Setup Wizard |
| :---: | :---: |
| ![Desktop Dashboard](demo-desktop.png) | ![Mobile & Setup](demo-setup.png) |
| :---: | :---: |
![Desktop Dashboard](2.png) | ![Desktop Dashboard](3.png) |
| :---: | :---: |
![Desktop Dashboard](4.png) | ![Desktop Dashboard](5.png) |

---

## Key Features

- **12M / 24M Budget Matrix:** Historical and projected category planning with account filter, month-end balance trajectory, current-month dashboard sync, and staged Actual commits.
- **Web Setup Wizard (No `.env` Editing Required):** Configure your Actual Budget server URL, password, budget (Sync ID), optional E2E encryption password, and dashboard login directly in the browser on first launch.
- **Multi-Month Cashflow Trajectory:** Combines live account balances and recurring scheduled transactions from Actual Budget with customizable daily variable spending burn rates.
- **Configurable Variable Budget Sliders:** Pick any subset of your Actual Budget categories (pre-filled with your current month's remaining balance) and add custom variable categories.
- **Flexible Bonus / Recurring Income Simulator:** Model one-time, monthly, quarterly, semi-annual, or annual payouts alongside your regular scheduled salary.
- **Credit Card Auto-Settlement:** Automatically simulates month-end credit card balance settlement from your primary checking account.
- **Loan Amortization & Payoff Forecaster:** Select any loan account from Actual, link scheduled payments, and configure interest rate (`% p.a.`) to project principal vs. interest split and payoff date.
- **Account Balance History & Monthly Cashflow Widget:** Reconstructs historical daily balances across customizable timeframes alongside a dedicated current-month cashflow breakdown.
- **Age of Money (FIFO) & 4-Month Transaction Calendar:** Tracks how long money rests before being spent and visualizes daily income vs. expense bars across a 4-month calendar view.
- **Bilingual & Multi-Currency:** Instant UI toggle between **German (DE)** and **English (EN)** as well as **EUR, USD, CHF, and GBP**.
- **Installable PWA:** Responsive mobile layout designed for smartphones and desktop browsers with server-side settings synchronization across devices.

---

## Quick Start with Docker Compose

1. Create a directory and download `docker-compose.yml`:
   ```bash
   mkdir actual-cashflow-forecast && cd actual-cashflow-forecast
   curl -O [https://raw.githubusercontent.com/danweb87/actual-cashflow-forecast/main/docker-compose.yml](https://raw.githubusercontent.com/danweb87/actual-cashflow-forecast/main/docker-compose.yml)
   ```

2. Start the container:
   ```bash
   docker compose up -d
   ```

3. Open `http://localhost:3000` in your browser. The **Setup Wizard** will guide you through connecting to your Actual Budget server (Sync ID is found in Actual under **Settings → Show advanced settings → Sync ID**).

---

## Security Recommendations

- Set a strong **Dashboard Password** in the Setup Wizard when exposing the dashboard beyond localhost.
- Place the container behind a TLS-terminating reverse proxy (e.g., Nginx Proxy Manager, Caddy, Traefik) so session cookies are transmitted exclusively over HTTPS (`Secure` flag is enabled automatically when `X-Forwarded-Proto: https` is present).

---

## License

MIT License — see [LICENSE](LICENSE) for details.
