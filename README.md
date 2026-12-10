# Actual Cashflow Forecast (v0.0.2)

> **👋 Hinweis zum Projekt / About this Project:**
> Dies ist ein reines privates Hobby-Projekt, das einfach aus Spaß an der Freude entstanden ist. Ich bin nur ein Amateur und habe das Dashboard mit viel Unterstützung durch KI (AI-assisted) entwickelt.
> **Jeder Tipp, Verbesserungsvorschlag oder Bug-Report wird aufmerksam gelesen — Hilfe und Pull Requests sind jederzeit herzlich willkommen!**
>
> *(English: This is a purely private hobby project built just for fun. I am just an amateur developer and built this with a lot of AI assistance. Every tip, bug report, or feedback is read — help and PRs are always welcome!)*

A self-hosted, mobile-friendly **Cashflow Forecast, Variable Budget Simulator, Loan Amortization & Multi-Month Budget Matrix Dashboard** built as a companion app for [Actual Budget](https://actualbudget.org/).

> **Read-Only Core & Optional Staged Matrix Commits:** By default, this application interacts with your Actual Budget server in read-only mode via the official `@actual-app/api`. Only when you explicitly edit future cells in the **12- / 24-Month Budget Matrix** and click **Save to Actual**, staged monthly budget amounts are written via `api.setBudgetAmount()`. All local configuration and simulation parameters are stored in `data/`.

---

## Screenshots (Demo Mode)

| Desktop Dashboard & Forecast | Mobile View & Setup Wizard |
| :---: | :---: |
| ![Desktop Dashboard](demo-desktop.png) | ![Mobile & Setup](demo-setup.png) |
| :---: | :---: |
| ![Desktop Dashboard](5.png) | ![Desktop Dashboard](2.png) |
| :---: | :---: |
| ![Desktop Dashboard](3.png) | ![Desktop Dashboard](4.png) |

---

## Key Features (English)

- **12- / 24-Month Budget Matrix & Staged Editing:** View historical actuals alongside future budgeted and scheduled expenses across 12 or 24 months, switch between combined, budgeted, actual/scheduled, or variance views, use bulk helpers (*Copy previous month to empty*, *Apply schedules*, *Smooth 12M average*), and commit staged changes to Actual Budget in one batch.
- **Month-End Balance Row & Net Worth Trajectory Chart:** Reconstructs exact historical month-end balances (`Actual EOM`) from past transactions and projects future month-end balances from your live balance, complete with a pinned footer row and embedded header trajectory chart.
- **Live Sync Between Dashboard & Budget Matrix:** Carries the dashboard's projected month-end balance and modified variable budget sliders 1:1 into the current month column of the matrix so both views share the same baseline.
- **Web Setup Wizard (No `.env` Editing Required):** Configure your Actual Budget server URL, password, budget (Sync ID), optional E2E encryption password, and dashboard login directly in the browser on first launch.
- **Multi-Month Cashflow Trajectory & Interactive Tooltips:** Combines live account balances and recurring scheduled transactions from Actual Budget with customizable daily variable spending burn rates and detailed per-day booking tooltips.
- **Configurable Variable Budget Sliders:** Pick any subset of your Actual Budget categories (pre-filled with your current month's remaining balance) and add custom variable categories.
- **Flexible Bonus / Recurring Income Simulator:** Model one-time, monthly, quarterly, semi-annual, or annual payouts alongside your regular scheduled salary (including optional early-salary mapping for the 1st–5th of a month).
- **Credit Card Auto-Settlement:** Automatically simulates month-end (or custom billing day) credit card balance settlement from your primary checking account.
- **Loan Amortization & Payoff Forecaster:** Select any loan account from Actual, link scheduled payments, and configure interest rate (`% p.a.`) to project principal vs. interest split and remaining debt at any target date.
- **Account Balance History, Monthly Cashflow & Recent Transactions:** Reconstructs historical daily balances across customizable timeframes alongside a current-month cashflow breakdown and searchable recent transactions list.
- **Age of Money (FIFO) & 4-Month Transaction Calendar:** Tracks how long money rests before being spent (with negative-balance reset) and visualizes daily income vs. expense bars across a 4-month calendar view.
- **Bilingual & Multi-Currency:** Instant UI toggle between **German (DE)** and **English (EN)** as well as **EUR, USD, CHF, and GBP**.
- **Installable PWA:** Responsive mobile layout designed for smartphones and desktop browsers with server-side settings synchronization across devices.

---

## Funktionsübersicht (Deutsch)

- **12- / 24-Monats-Budget-Matrix & Staged-Editing:** Vergleicht historische Ist-Werte mit geplanten Budgets und Terminplänen über 12 oder 24 Monate, bietet umschaltbare Ansichten (*Kombiniert*, *Soll*, *Ist + Terminpläne*, *Differenz*) sowie Komfort-Aktionen (*Vormonat → leere Monate*, *Terminpläne übernehmen*, *12M-Schnitt glätten*) und überträgt vorgemerkte Änderungen gebündelt per Klick an Actual Budget.
- **Kontostand Ende des Monats & Vermögensverlauf-Graph:** Rekonstruiert für vergangene Monate den exakten historischen Kontostand zum Monatsletzten (`Ist (Ultimo)`), schreibt ab dem aktuellen Kontostand die Zukunftsprognose fort und visualisiert den Verlauf in einer fixierten Fußzeile samt integriertem Linien-Chart.
- **Live-Abgleich zwischen Dashboard & Budget-Matrix:** Übernimmt den im Dashboard berechneten Monatsend-Saldo sowie veränderte Kategorie-Regler 1:1 in die Spalte des aktuellen Monats der Matrix, damit beide Ansichten nahtlos auf derselben Basis aufbauen.
- **Web-Einrichtungs-Assistent (ohne `.env`-Bearbeitung):** Konfiguriere Actual-Server-URL, Passwort, Budget (Sync-ID), optionale Ende-zu-Ende-Verschlüsselung und Dashboard-Login beim ersten Start direkt im Browser.
- **Mehrmonatige Cashflow-Prognose & interaktive Tooltips:** Kombiniert Live-Kontostände und wiederkehrende Terminpläne aus Actual Budget mit variablen Tagesverbräuchen und detaillierten Tages-Pop-ups aller fälligen Buchungen.
- **Konfigurierbare variable Budget-Regler:** Wähle beliebige Actual-Kategorien (vorbelegt mit dem aktuellen Restbudget) und ergänze eigene variable Puffer-Kategorien.
- **Flexibler Bonus- & Gehalts-Simulator:** Simuliert einmalige, monatliche, vierteljährliche, halbjährliche oder jährliche Sonderzahlungen zusätzlich zum regulären Gehalt (inklusive optionaler `1.–5. → Vormonat`-Zuordnung).
- **Automatischer Kreditkarten-Ausgleich:** Simuliert den automatischen Ausgleich von Kreditkartensalden zum Monatsende oder an einem frei wählbaren Abrechnungstag über das Girokonto.
- **Darlehens-, Zins- & Tilgungsrechner:** Verknüpft Darlehenskonten mit Actual-Terminplänen, berechnet den monatlichen Zins- und Tilgungsanteil (`% p.a.`) und ermittelt die Restschuld zu jedem beliebigen Stichtag.
- **Kontostands-Historie, Monats-Cashflow & Letzte Buchungen:** Zeigt historische Kontosalden über frei wählbare Zeiträume, eine Cashflow-Auswertung für den laufenden Monat sowie eine durchsuchbare Liste der letzten Buchungen.
- **Alter des Geldes (FIFO) & 4-Monats-Transaction-Calendar:** Berechnet die durchschnittliche Liegedauer des Geldes vor der Ausgabe und visualisiert tägliche Einnahmen- und Ausgabenbalken im 4-Monats-Kalender.
- **Zweisprachig & Multi-Währung:** Sofortige Umschaltung zwischen **Deutsch (DE)** und **Englisch (EN)** sowie **EUR, USD, CHF und GBP**.
- **Installierbare PWA:** Responsives Design für Smartphone und Desktop mit serverseitiger Einstellungs-Synchronisation über mehrere Geräte hinweg.

---

## Quick Start with Docker Compose

1. Create a directory and download `docker-compose.yml`:
   ```bash
   mkdir actual-cashflow-forecast && cd actual-cashflow-forecast
   curl -O https://raw.githubusercontent.com/danweb87/actual-cashflow-forecast/main/docker-compose.yml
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
