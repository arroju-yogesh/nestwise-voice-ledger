# Nestwise Voice Ledger

Create a simple web application where:

The user will try to enter his income and expenses, and we need to calculate the total income and total expenses. This is at a personal level.

I also want to give an option to create a group where all his family members will join. From the group, everyone will add their income and their expenses so that, as a group, as a family, they can see how much they are trying to spend and what income is generated monthly. They can try to organize or plan their expenses so they can get better every month.

Two things: we will try to create personal expenses, where he will try to do that, and another part where we are trying to create a group, add all his family members, and then manage things.

Another idea is: instead of entering manually, what if we give voice as an input, from voice to text, to convert all this text? For example, the user will say, "I got a salary created this month of 50,000, and I have already paid my EMI of 10,000." It should be able to divide what the income is and what the payment or EMI is that he has paid. He has to differentiate those things and try to add them to the respective income and expenditure things. It should try to provide analytics. We should give a voice assistant in both family and personal.               
So, if you have, before starting to build, go through this, and we will just try to. It should be a simple app which should not consume more of our credits or anything. Just a simple app which will give neat and clear

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://nestwise-voice-ledger.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/6f9084a6-1dcb-46a4-b6e4-ac0a007a0a05).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

### Run locally

```sh
git clone <this-repository-url>
cd <repository-name>
npm ci
npm run dev
```

Use Node.js 22 or newer and npm. Before starting the app, copy `.env.example` to `.env` and set your Supabase project URL and publishable key in both the server (`SUPABASE_*`) and client (`VITE_SUPABASE_*`) variables. The development server is available at http://localhost:3000.

### Run with Docker Compose

Install and start Docker Desktop, then create and configure `.env` as described above. From the project root, run:

```sh
docker compose up --build
```

Open http://localhost:3000. Press `Ctrl+C` to stop the app, or run `docker compose down` to stop and remove the container.
