import { Route, Routes } from "react-router-dom";
import Feed from "./Feed";
import Artists from "./Artists";
import ArtistDetail from "./ArtistDetail";
import Submit from "./Submit";
import StudioRouteAuthorityShell from "./components/studio/mentor/authority/StudioRouteAuthorityShell.jsx";
import {createStudioBrowserSessionFactory} from "./components/studio/mentor/authority/StudioBrowserSessionFactory.mjs";
const createSession = createStudioBrowserSessionFactory({baseUrl:import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_BACKEND_URL || ""});

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Feed />} />
      <Route path="/artists" element={<Artists />} />
      <Route path="/artists/:id" element={<ArtistDetail />} />
      <Route path="/submit" element={<Submit />} />
      <Route
        path="/studio"
        element={<StudioRouteAuthorityShell createSession={createSession} />}
      />
    </Routes>
  );
}
