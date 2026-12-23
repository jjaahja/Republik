import "@fontsource-variable/archivo/wdth.css";
import "./stil.css";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";

const ziel = document.getElementById("app");
if (ziel) createRoot(ziel).render(<App />);
