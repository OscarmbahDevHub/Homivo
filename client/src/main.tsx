import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import App from "./App.tsx";
import { AuthProvider } from "./auth.tsx";
import HomeActions from "./components/HomeActions.tsx";
import Nav from "./components/Nav.tsx";
import "./index.css";
import Dashboard from "./pages/Dashboard.tsx";
import Listing from "./pages/Listing.tsx";
import Login from "./pages/Login.tsx";
import MapPage from "./pages/MapPage.tsx";
import Recommend from "./pages/Recommend.tsx";
import Saved from "./pages/Saved.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <Nav />
        <Routes>
          <Route path="/" element={<App />} />
          <Route path="/homes/:id" element={<><Listing /><HomeActions /></>} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/recommend" element={<Recommend />} />
          <Route path="/login" element={<Login />} />
          <Route path="/saved" element={<Saved />} />
          <Route path="/dashboard" element={<Dashboard />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </StrictMode>,
);