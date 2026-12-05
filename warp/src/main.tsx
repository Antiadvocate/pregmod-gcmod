import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import ArtLab from "./views/ArtLab";
import UpdateBar from "./views/UpdateBar";
import "./index.css";
import { initGraphics } from "./lib/graphics";

initGraphics();

// The body lab pulls in three.js, so it loads on its own and only when asked for.
const HumanLab = lazy(() => import("./views/HumanLab"));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {location.hash.startsWith("#mhlab") ? <Suspense fallback={null}><HumanLab /></Suspense> : location.hash.startsWith("#artlab") ? <ArtLab /> : <App />}
    <UpdateBar />
  </StrictMode>,
);
