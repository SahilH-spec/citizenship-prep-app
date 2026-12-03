import { useState } from "react";
import { Home, type Screen } from "./screens/Home";
import { CivicsStudy } from "./screens/CivicsStudy";
import { CivicsMock } from "./screens/CivicsMock";
import { ReadingTest } from "./screens/ReadingTest";
import { WritingTest } from "./screens/WritingTest";
import { Listening } from "./screens/Listening";
import { Facts } from "./screens/Facts";
import { Interview } from "./screens/Interview";
import { Readiness } from "./screens/Readiness";

export default function App() {
  const [screen, setScreen] = useState<Screen | "home">("home");
  const go = (s: Screen | "home") => {
    setScreen(s);
    window.scrollTo(0, 0);
  };
  const home = () => go("home");
  switch (screen) {
    case "study": return <CivicsStudy back={home} />;
    case "mock":
    case "diagnostic": return <CivicsMock key={screen} mode={screen} back={home} />;
    case "reading": return <ReadingTest back={home} />;
    case "writing": return <WritingTest back={home} />;
    case "listening": return <Listening back={home} />;
    case "facts": return <Facts back={home} />;
    case "interview": return <Interview back={home} openFacts={() => go("facts")} />;
    case "readiness": return <Readiness back={home} />;
    default: return <Home go={go} />;
  }
}
