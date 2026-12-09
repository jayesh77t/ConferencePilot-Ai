import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ConferenceProvider } from './context/ConferenceContext';
import WorkspaceLayout from './layouts/WorkspaceLayout';
import AgentWorkspacePage from './pages/AgentWorkspacePage';
import BudgetPage from './pages/BudgetPage';
import CreateConferencePage from './pages/CreateConferencePage';
import LandingPage from './pages/LandingPage';
import OverviewPage from './pages/OverviewPage';
import RegistrationPage from './pages/RegistrationPage';
import ReportsPage from './pages/ReportsPage';
import RisksPage from './pages/RisksPage';
import RoomsPage from './pages/RoomsPage';
import SchedulePage from './pages/SchedulePage';
import SettingsPage from './pages/SettingsPage';
import SpeakersPage from './pages/SpeakersPage';
import TasksPage from './pages/TasksPage';
import TracksPage from './pages/TracksPage';
import WorkshopsPage from './pages/WorkshopsPage';

export default function App() {
  return (
    <ConferenceProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/app" element={<WorkspaceLayout />}>
            <Route index element={<Navigate to="/app/overview" replace />} />
            <Route path="overview" element={<OverviewPage />} />
            <Route path="create" element={<CreateConferencePage />} />
            <Route path="agents" element={<AgentWorkspacePage />} />
            <Route path="schedule" element={<SchedulePage />} />
            <Route path="tracks" element={<TracksPage />} />
            <Route path="speakers" element={<SpeakersPage />} />
            <Route path="rooms" element={<RoomsPage />} />
            <Route path="registration" element={<RegistrationPage />} />
            <Route path="workshops" element={<WorkshopsPage />} />
            <Route path="budget" element={<BudgetPage />} />
            <Route path="tasks" element={<TasksPage />} />
            <Route path="risks" element={<RisksPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ConferenceProvider>
  );
}
