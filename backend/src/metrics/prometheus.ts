import client from 'prom-client';

const register = new client.Registry();
client.collectDefaultMetrics({ register });

export const newReservationsCounter = new client.Counter({
  name: 'new_reservations_total',
  help: 'Total number of new reservations created',
  labelNames: ['restaurant_id', 'restaurant_name'],
});

register.registerMetric(newReservationsCounter);

export const metricsRegistry = register;

export const getMetricsSnapshot = () => register.metrics();

export const metricsContentType = register.contentType;
