import { useState } from "react";
import { Home } from "./screens/Home";
import { CivicsStudy } from "./screens/CivicsStudy";

type Screen = "home" | "civics";

export default function App() {
  const [screen, setScreen] = useState<Screen>("home");
  if (screen === "civics") return <CivicsStudy back={() => setScreen("home")} />;
  return <Home go={setScreen} />;
}
