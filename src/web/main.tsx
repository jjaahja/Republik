import "@fontsource-variable/archivo/wdth.css";
import "./stil.css";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { merkeHerkunft, zuruecktaste } from "./huelle.ts";

merkeHerkunft();
zuruecktaste();
const ziel = document.getElementById("app");
if (ziel) createRoot(ziel).render(<App />);
