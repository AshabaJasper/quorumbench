import { createRoot } from "react-dom/client";
import { Facts, Footer, HowItWorks, Limits, Masthead, Question } from "./Intro";
import { Tool } from "./Tool";
import "./style.css";

createRoot(document.getElementById("root")!).render(
  <>
    <Masthead />
    <main className="wrap" id="top">
      <Question />
      <Facts />
      <Tool />
      <HowItWorks />
      <Limits />
      <Footer />
    </main>
  </>,
);
