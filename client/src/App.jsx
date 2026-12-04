import { useState } from 'react';
import { AuthProvider } from './context/AuthContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import Header from './components/Header.jsx';
import LoginModal from './components/LoginModal.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import PlantsPage from './pages/PlantsPage.jsx';
import DevicesPage from './pages/DevicesPage.jsx';

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');

  return (
    <AuthProvider>
      <SocketProvider>
        <div className="min-h-screen flex flex-col">
          <Header activePage={activePage} onNavigate={setActivePage} />
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
            {activePage === 'dashboard' && <DashboardPage />}
            {activePage === 'history' && <HistoryPage />}
            {activePage === 'plants' && <PlantsPage />}
            {activePage === 'devices' && <DevicesPage />}
          </main>
          <LoginModal />
        </div>
      </SocketProvider>
    </AuthProvider>
  );
}
