import "@fontsource-variable/besley/wght.css";
import "@fontsource-variable/libre-franklin/wght.css";
import "./stil.css";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";

const ziel = document.getElementById("app");
if (ziel) createRoot(ziel).render(<App />);
