# Cultural Event Ticketing System

A web-based platform for managing cultural events and ticket sales. The system enables event organisers to create and manage events, while attendees can discover events, purchase tickets, access digital tickets, and have them validated at event entrances.

## 1. Project Overview

The Cultural Event Ticketing System is developed to simplify cultural event management and ticketing. It provides a centralised platform for event publication, ticket purchasing, ticket validation, and event analytics.

The system uses a separate frontend and backend architecture, with Supabase providing authentication, database services, and event image storage.

## 2. Technology Stack

| Component | Technology |
| --- | --- |
| Frontend | Next.js, React, TypeScript |
| Backend | Python, Django, Django REST Framework |
| Authentication | Supabase Auth |
| Database | Supabase PostgreSQL |
| File Storage | Supabase Storage |
| Frontend Hosting | Vercel |
| Backend Hosting | Render |
| Version Control | Git and GitHub |

## 3. User Roles

### Organiser
- Create and manage cultural events.
- Update event information.
- Monitor ticket sales and event capacity.
- View event analytics.
- Scan and validate attendee tickets.

### Attendee
- Browse available cultural events.
- Purchase event tickets.
- Access digital tickets.
- View ticket information and status.

## 4. Main Features

- User registration and login.
- Role-based access control.
- Event creation and management.
- Event image uploads.
- Ticket purchasing with capacity validation.
- Unique ticket codes.
- Digital ticket access.
- Ticket scanning and validation.
- Ticket lifecycle management.
- Event sales and capacity analytics.

## 5. System Architecture

The application follows a client-server architecture.
- **Next.js frontend:** Provides the user interface and communicates with the Django API.
- **Django backend:** Handles business logic, API endpoints, authorization, ticket operations, and validation.
- **Supabase Auth:** Manages user authentication.
- **Supabase PostgreSQL:** Stores application business data.
- **Supabase Storage:** Stores event images.

The frontend sends authentication tokens with protected API requests. Django validates the Supabase JWT before allowing access to protected resources.

## 6. Project Structure

cultural-event-ticketing-system/
├── backend/
│   ├── config/
│   ├── ticketing/
│   ├── .env.example
│   ├── manage.py
│   └── requirements.txt
│
├── frontend/
│   ├── app/
│   ├── components/
│   ├── lib/
│   ├── public/
│   ├── .env.example
│   └── package.json
│
├── supabase/
│   └── sql/
│       ├── 01_schema.sql
│       ├── 02_sample_data.sql
│       ├── 03_atomic_ticket_sale.sql
│       ├── 04_update_event.sql
│       ├── 05_ticket_cancellation.sql
│       └── 06_ticket_lifecycle.sql
│
└── .gitignore

## 7. Prerequisites

Install the following before running the project:
- Python 3.13 or a compatible version.
- Node.js and npm.
- A Supabase project.
- Git.

## 8. Local Installation and Setup

### 8.1 Clone the Repository

git clone <YOUR_GITHUB_REPOSITORY_URL>
cd cultural-event-ticketing-system

### 8.2 Backend Setup

Open a terminal in the project root:

cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

Create a .env file inside the backend/ directory using .env.example as a reference.

Configure the required environment variables:

DJANGO_SECRET_KEY=your-django-secret-key
DJANGO_DEBUG=True
DJANGO_ALLOWED_HOSTS=127.0.0.1,localhost

SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SECRET_KEY=your-supabase-secret-key

CORS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

Start the Django development server:

python manage.py runserver

Backend default address:
http://127.0.0.1:8000

### 8.3 Frontend Setup

Open another terminal:

cd frontend
npm install

Create .env.local using .env.example as a reference:

NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000

Start the frontend:

npm run dev

Frontend default address:
http://localhost:3000

## 9. Supabase Database Setup

1. Create a Supabase project.
2. Open the SQL Editor in the Supabase dashboard.
3. Execute the SQL scripts in the correct order:
  - 01_schema.sql
  - 02_sample_data.sql
  - 03_atomic_ticket_sale.sql
  - 04_update_event.sql
  - 05_ticket_cancellation.sql
  - 06_ticket_lifecycle.sql
4. Create the event-images Storage bucket.
5. Configure the necessary storage permissions.
6. Configure Supabase authentication and the required user roles.

Use the Supabase secret key only on the backend. Never expose it through frontend environment variables.

## 10. Deployment

The application is designed for deployment using:
- Frontend: Vercel
- Backend: Render
- Database, Authentication and Storage: Supabase

Production environment variables must be configured through the respective hosting platform dashboards.

Do not commit .env, .env.local, or production credentials to GitHub.

## 11. Testing

The backend includes automated tests for:
- Authentication.
- API authorization.
- Event management.
- Ticket purchasing.
- Ticket scanning.
- Ticket lifecycle operations.

Run backend tests:

python manage.py test ticketing.tests

Frontend checks:

npx tsc --noEmit
npm run lint
npm run build

## 12. Security Considerations

- Authentication through Supabase Auth.
- JWT validation on protected backend endpoints.
- Role-based authorization.
- Server-side ticket validation.
- Ticket capacity enforcement.
- Unique ticket codes.
- Protection against repeated ticket scanning.
- Environment-based secret management.

## 13. Project Information

Project: Cultural Event Ticketing System
Module: Client Server Architecture
Project Number: 74
Academic Programme: Bachelor of Business and Information Technology (BIT)
Institution: University of Rwanda
