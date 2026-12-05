import { useContext } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { AuthContext } from '../context/AuthContextDefinition.jsx';

export default function PrivateRoute({ children }) {
  const { user, loading } = useContext(AuthContext);

  if (loading) return null;
  return user ? children ?? <Outlet /> : <Navigate to="/login" replace />;
}