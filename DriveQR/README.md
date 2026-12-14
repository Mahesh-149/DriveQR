# DriveQR — Dynamic UPI Payment QR Code Generator

DriveQR is a dynamic NPCI-compliant UPI Payment QR Code Generator built with an independent **Java 21 + Spring Boot 3.x microservices architecture** and a decoupled **React + Vite + Tailwind CSS** frontend.

## Architecture Overview

| Service | Port | Database | Role |
| :--- | :--- | :--- | :--- |
| `service-registry` | `8761` | Stateless | Netflix Eureka Server for dynamic service discovery |
| `api-gateway` | `8080` | Stateless | Spring Cloud Gateway single entry point, CORS, and correlation logging |
| `merchant-service` | `8081` | MySQL 8 (`driveqr_merchant_db`) | Saved merchant UPI VPA profiles with strict regex validation |
| `qr-generator-service` | `8082` | Stateless | Google ZXing QR PNG engine, NPCI URI builder, OpenFeign clients |
| `transaction-service` | `8083` | MySQL 8 (`driveqr_txn_db`) | Paginated QR ledger, status updates (`GENERATED`, `MARKED_PAID`, `EXPIRED`), summary metrics |
| `driveqr-frontend` | `5173` | Browser SPA | Decoupled React + Vite + Tailwind UI talking exclusively to `http://localhost:8080` |

## NPCI UPI Deep Link Format

Every generated QR code encodes a standard exact-amount INR deep link:

```text
upi://pay?pa={upiId}&pn={encodedPayeeName}&am={formattedAmount}&cu=INR&tr={txnRef}&tn={encodedNote}
```

- **UPI ID Regex:** `^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$`
- **Amount Bounds:** `> 0.00` and `<= 100000.00` INR (formatted to 2 decimal places)
- **Transaction Reference (`tr`):** `DQR-<timestamp>-<shortUUID>`

## Quick Start with Docker Compose

1. Configure environment variables:
   ```bash
   cd DriveQR
   cp .env.example .env
   # Edit .env and set MYSQL_ROOT_PASSWORD and DB_PASSWORD
   ```

2. Build and start all microservices, MySQL 8 databases, and the frontend:
   ```bash
   docker compose up --build
   ```

3. Open the endpoints:
   - **Frontend UI:** `http://localhost:5173`
   - **API Gateway:** `http://localhost:8080`
   - **Eureka Dashboard:** `http://localhost:8761`
   - **Merchant Swagger UI:** `http://localhost:8081/swagger-ui.html`
   - **QR Generator Swagger UI:** `http://localhost:8082/swagger-ui.html`
   - **Transaction Swagger UI:** `http://localhost:8083/swagger-ui.html`

## Local Maven Development

Start services in order after starting MySQL 8:

```bash
cd backend/service-registry && mvn spring-boot:run
cd backend/merchant-service && DB_PASSWORD=your_password mvn spring-boot:run
cd backend/transaction-service && DB_PASSWORD=your_password mvn spring-boot:run
cd backend/qr-generator-service && mvn spring-boot:run
cd backend/api-gateway && mvn spring-boot:run
```

Then start the decoupled frontend on port `5173`:

```bash
cd frontend/driveqr-frontend
npm install
npm run dev
```

## REST API Endpoints (via `http://localhost:8080`)

### Merchant Service
- `POST /api/merchants` — Register/save a UPI ID and payee name
- `GET /api/merchants` — List saved UPI profiles
- `GET /api/merchants/{id}` — Fetch profile details
- `DELETE /api/merchants/{id}` — Remove a profile

### QR Generator Service
- `POST /api/qr/generate` — Generate Base64 PNG + metadata JSON and log transaction asynchronously
- `GET /api/qr/image` — Stream raw `image/png` binary (`?upiId=...&payeeName=...&amount=50.00&size=300&download=true`)

### Transaction Service
- `POST /api/transactions` — Record a generated QR transaction
- `GET /api/transactions` — Paginated ledger (`upiId`, `minAmount`, `maxAmount`, `status`, `fromDate`, `toDate`, `page`, `size`)
- `PATCH /api/transactions/{txnRef}/status` — Update status (`GENERATED`, `MARKED_PAID`, `EXPIRED`)
- `GET /api/transactions/summary` — Aggregate count and INR amount summary
