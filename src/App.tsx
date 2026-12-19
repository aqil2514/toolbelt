import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/layout";
import Home from "./pages/home";
import Settings from "./pages/settings";
import RemoveBackground from "./tools/RemoveBackground";
import Upscaler from "./tools/Upscaler";
import Transcribe from "./tools/Transcribe";
import PasFoto from "./tools/PasFoto";
import "./App.css";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="upscaler" element={<Upscaler />} />
          <Route path="remove-background" element={<RemoveBackground />} />
          <Route path="transcribe" element={<Transcribe />} />
          <Route path="pas-foto" element={<PasFoto />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
