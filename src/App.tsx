import { useState } from "react";
import { Home, type Screen } from "./screens/Home";
import { Civics } from "./screens/Civics";
import { ReadingTest } from "./screens/ReadingTest";
import { WritingTest } from "./screens/WritingTest";
import { Listening } from "./screens/Listening";
import { Facts } from "./screens/Facts";
import { Interview } from "./screens/Interview";
import { Readiness } from "./screens/Readiness";
import { SettingsProvider } from "./lib/settings";

export default function App() {
  return (
    <SettingsProvider>
      <Router />
    </SettingsProvider>
  );
}

function Router() {
  const [screen, setScreen] = useState<Screen | "home">("home");
  const go = (s: Screen | "home") => {
    setScreen(s);
    window.scrollTo(0, 0);
  };
  const home = () => go("home");
  switch (screen) {
    case "civics": return <Civics back={home} />;
    case "reading": return <ReadingTest back={home} switchTo={() => go("writing")} />;
    case "writing": return <WritingTest back={home} switchTo={() => go("reading")} />;
    case "listening": return <Listening back={home} />;
    case "facts": return <Facts back={home} />;
    case "interview": return <Interview back={home} openReadiness={() => go("readiness")} />;
    case "readiness": return <Readiness back={home} go={(part) => go(part === "interview" ? "interview" : part)} />;
    default: return <Home go={go} />;
  }
}
