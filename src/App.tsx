import { useState } from "react";
import { Home, type Screen } from "./screens/Home";
import { CivicsStudy } from "./screens/CivicsStudy";
import { CivicsMock } from "./screens/CivicsMock";

export default function App() {
  const [screen, setScreen] = useState<Screen | "home">("home");
  const home = () => setScreen("home");
  if (screen === "study") return <CivicsStudy back={home} />;
  if (screen === "mock" || screen === "diagnostic") return <CivicsMock key={screen} mode={screen} back={home} />;
  return <Home go={setScreen} />;
}
