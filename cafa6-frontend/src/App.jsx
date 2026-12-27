import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import AppLayout from './components/layout/AppLayout';
import Login from './pages/Login';
import Register from './pages/Register';
import SequenceSubmission from './pages/SequenceSubmission';
import ResultsDashboard from './pages/ResultsDashboard';
import PredictionHistory from './pages/PredictionHistory';
import Evaluation from './pages/Evaluation';
import AdminPanel from './pages/AdminPanel';
import NotFound from './pages/NotFound';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import UpdatePassword from './pages/UpdatePassword';
import Overview from './pages/Overview';

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-teal-100 border-t-[#478593] rounded-full animate-spin"></div>
      </div>
    );
  }
  
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  
  return children;
};

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
            <Route index element={<Navigate to="/submit" replace />} />
            <Route path="overview" element={<Overview />} />
            <Route path="submit" element={<SequenceSubmission />} />
            <Route path="dashboard" element={<ResultsDashboard />} />
            <Route path="history" element={<PredictionHistory />} />
            <Route path="evaluation" element={<Evaluation />} />
            <Route path="admin" element={<AdminPanel />} />
            <Route path="update-password" element={<UpdatePassword />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          {/* Catch-all route outside of ProtectedRoute for full page 404 */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
