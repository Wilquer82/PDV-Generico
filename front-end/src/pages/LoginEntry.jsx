import { Navigate } from 'react-router-dom';
import Login from './Login.jsx';

export default function LoginEntry() {
  if (import.meta.env.VITE_DEMO_MODE === 'true') {
    return <Navigate to="/entregas" replace />;
  }
  return <Login />;
}
