import api from './api.jsx';
import { createDemoDeliveryApi } from './demoDeliveryApi.js';

const deliveryDataApi = import.meta.env.VITE_DEMO_MODE === 'true'
  ? createDemoDeliveryApi(globalThis.sessionStorage)
  : api;

export default deliveryDataApi;
