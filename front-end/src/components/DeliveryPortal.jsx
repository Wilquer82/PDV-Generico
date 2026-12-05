import { Link } from 'react-router-dom';

export default function DeliveryPortal({ courier = false, plataforma = false, className = '', children }) {
  return <div className={`delivery-app ${courier ? 'delivery-courier' : ''} ${className}`}>
    <header className="delivery-header"><Link to={courier ? '/entregador' : plataforma ? '/plataforma' : '/admin'} className="delivery-brand">Delivery<span>Link</span></Link><span>{courier ? 'Entregador' : plataforma ? 'Plataforma' : 'Seu comércio'}</span></header>
    <main className="delivery-main">{children}</main>
  </div>;
}