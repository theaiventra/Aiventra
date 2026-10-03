# Running Aiventra locally

Two terminals. Backend first.

## Terminal 1 — backend

```powershell
cd C:\Users\1234k\dev\pitcher\backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

Edit `.env` and add at least one key (Gemini's free tier is enough to start):

```
GEMINI_API_KEY=AIza...
```

```powershell
uvicorn app.main:app --reload --port 8000
```

Confirm at http://localhost:8000/health — it tells you which keys it found.

## Terminal 2 — frontend

```powershell
cd C:\Users\1234k\dev\pitcher\frontend
npm install
npm run dev
```

Open http://localhost:3000

## Try it

**Start analysis** → **Fill with demo data** → **Start interview**.

Now answer the first question badly on purpose — *"founders really struggle with this, there's
a lot of interest"* — and watch what happens. You should get a **"A bit more detail would help"**
chip, a reason, and a **Following up** question that re-asks the same point rather than moving on.

Then answer the next one properly, with a number, and watch it advance.

That contrast is the entire product thesis. If it does not feel different from ChatGPT when
you use it yourself, that is your answer, and it cost you a weekend rather than six months.

## Before you demo

```powershell
cd C:\Users\1234k\dev\pitcher\backend  && python -m pytest tests/ -q
cd C:\Users\1234k\dev\pitcher\frontend && npm run build
```

Then run one full interview yourself so the models are warm and you know what it does.
