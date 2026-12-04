# Architecture

Prompt injection occurs when untrusted text attempts to take on the authority of trusted instructions. The project aims to surface suspicious evidence and support mitigation decisions. A full detection implementation will need to measure false positives and false negatives on known evaluation data.

```mermaid
flowchart LR
  Visitor -->|HTTPS| Website[React landing page]
  Website -->|GET /health| Route[Vite proxy or Firebase Hosting]
  Route --> API[FastAPI liveness endpoint]
```

The current API reads no prompts and has no database or third-party AI dependency. Future protected endpoints will verify Firebase ID tokens and enforce scan ownership in the backend. Firestore client access is closed in the initial rules.
