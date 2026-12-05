import Layout from '../components/Layout.jsx';
import PrivateRoute from '../components/PrivateRoute.jsx';
import Entregas from './Entregas.jsx';

export default function DeliveryEntry() {
  return (
    <PrivateRoute>
      <Layout>
        <Entregas />
      </Layout>
    </PrivateRoute>
  );
}