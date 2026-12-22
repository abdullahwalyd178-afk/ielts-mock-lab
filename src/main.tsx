import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

// The paper must not be machine-translated: IELTS is testing English comprehension.
document.documentElement.setAttribute("translate", "no");
document.documentElement.classList.add("notranslate");
document.documentElement.setAttribute("lang", "en");

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
