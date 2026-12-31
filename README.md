# SkyMetropolis

An interactive 3D isometric city builder built with React, Three.js (`@react-three/fiber` & `@react-three/drei`), Express, and the Gemini API for dynamic city advisor goals and live news events.

## Features

- **3D Isometric World**: Build roads, houses, shops, factories, and parks on a 15×15 island with live traffic, walking citizens, drifting clouds, and circling birds.
- **Strict Pan Mode (`Esc`)**: Press `Esc` (or select the **Pan** tool in the toolbar) to pan and inspect the city freely without placing, bulldozing, or repairing tiles. Dragging to pan while holding a build tool also prevents accidental placement.
- **Disasters & Recovery**: Survive random urban fires, lightning storms, seismic tremors, and micro-meteor strikes, then repair or reconstruct damaged structures individually or all at once.
- **AI City Advisor & Sandbox Modes**: Receive dynamic expansion quests and city news headlines powered by Gemini, or toggle off AI to play in free-play Sandbox mode.

## Controls

| Action | Control |
| --- | --- |
| **Strict Pan Mode** | Press `Esc` or click **Pan** in the toolbar |
| **Pan Camera** | Left-click + drag |
| **Rotate Camera** | Right-click + drag |
| **Zoom** | Mouse wheel / pinch |
| **Place / Bulldoze / Repair** | Select a tool and left-click a tile |

## Local Setup & Run Instructions

### Prerequisites

- **Node.js** 20+ and **npm**
- A **Gemini API key** (optional if playing in Sandbox mode, required for AI City Advisor goals and news)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and add your Gemini API key:

```bash
cp .env.example .env
```

Edit `.env`:

```env
GEMINI_API_KEY="your_actual_gemini_api_key"
```

### 3. Start the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Production Build & Start

```bash
npm run build
npm start
```
