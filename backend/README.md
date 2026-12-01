# HealBytes Backend

Complete FastAPI + PostgreSQL backend for **HealBytes**, a healthcare coordination platform for Patients and Doctors.

## Tech Stack

- **Framework:** FastAPI (Python 3.11+)
- **Database:** PostgreSQL + SQLAlchemy 2.0 + Alembic
- **Validation:** Pydantic v2 + `pydantic-settings`
- **Auth:** JWT (`python-jose`) + Argon2 password hashing (`argon2-cffi`)
- **Real-time Chat:** REST + WebSockets
- **Email:** Configurable SMTP with HTML templates & safe dev logging fallback
- **Payments:** Razorpay Test Mode (+ development simulated fallback when keys are unset)
- **PDF Generation:** ReportLab (prescription PDFs)
- **Containerization:** Docker + Docker Compose

---

## Local Setup (with Docker Compose for PostgreSQL)

1. Navigate to `backend/`:
   ```bash
   cd backend
   ```

2. Create your `.env` from `.env.example`:
   ```bash
   cp .env.example .env
   ```

3. Start PostgreSQL via Docker Compose:
   ```bash
   docker compose up -d db
   ```

4. Create a Python virtual environment and install dependencies:
   ```bash
   python -m venv .venv
   # Windows: .venv\Scripts\activate
   # Linux/macOS: source .venv/bin/activate
   pip install -r requirements.txt
   ```

5. Run database migrations:
   ```bash
   alembic upgrade head
   ```

6. Seed demo data:
   ```bash
   python -m app.seed
   ```

7. Start the FastAPI server:
   ```bash
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```

8. Open API docs:
   - Swagger UI: `http://localhost:8000/docs`
   - ReDoc: `http://localhost:8000/redoc`
   - Health Check: `http://localhost:8000/health`

---

## Demo Accounts (Seeded by `python -m app.seed`)

All demo accounts share password: **`DemoUser123!`**

| Role | Name | Email | Specialization |
|---|---|---|---|
| `DOCTOR` | Dr. Aarav Sharma | `dr.sharma@healbytes.demo` | Cardiology |
| `DOCTOR` | Dr. Meera Nair | `dr.nair@healbytes.demo` | Dermatology |
| `DOCTOR` | Dr. Rohan Verma | `dr.verma@healbytes.demo` | General Medicine |
| `PATIENT` | Ananya Patel | `ananya.patient@healbytes.demo` | — |
| `PATIENT` | Kabir Singh | `kabir.patient@healbytes.demo` | — |
| `PATIENT` | Priya Menon | `priya.patient@healbytes.demo` | — |

---

## Running Tests

```bash
cd backend
pytest -v
```

---

## Deployment (e.g., Render)

1. Provision a managed PostgreSQL instance and copy its connection string into `DATABASE_URL` (use `postgresql+psycopg2://...`).
2. Set `SECRET_KEY` to a strong random value, set `APP_ENV=production`, `DEBUG=false`, and configure `CORS_ORIGINS` and `FRONTEND_URL` to your deployed frontend URL(s).
3. Configure SMTP (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USERNAME`, `EMAIL_PASSWORD`, `EMAIL_FROM`) and Razorpay (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`).
4. Build & start using `backend/Dockerfile` or start command:
   ```bash
   alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT
   ```

See [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) for the complete endpoint reference.
