// Routes of the app.
// Visitors who are not logged in see the public website (Home, Features, About, Contact).
// Logged-in users see their projects at "/" instead of the home page.
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import Navbar from './components/Navbar.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ProjectsPage from './pages/ProjectsPage.jsx';
import BoardPage from './pages/BoardPage.jsx';
import { AboutPage, ContactPage, FeaturesPage, HomePage, HowToUsePage, SiteLayout } from './site/Site.jsx';

// Wraps a page: waits for the login check, then shows the page or redirects to /login.
function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="state">Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <>
      <Navbar />
      <main className="container">{children}</main>
    </>
  );
}

export default function App() {
  const { user, loading } = useAuth();
  const visitor = !loading && !user; // true once we know nobody is logged in

  return (
    <Routes>
      <Route element={<SiteLayout />}>
        {visitor && <Route path="/" element={<HomePage />} />}
        <Route path="/features" element={<FeaturesPage />} />
        <Route path="/how-to-use" element={<HowToUsePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
      </Route>

      <Route path="/login" element={<LoginPage />} />
      {!visitor && <Route path="/" element={<Protected><ProjectsPage /></Protected>} />}
      <Route path="/projects/:projectId" element={<Protected><BoardPage /></Protected>} />
      {/* Any unknown address goes back to the start page. */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
