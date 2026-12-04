// Colores por caja (variables de la paleta validada en index.css) y formato de pesos.
export const COLOR_AREA = { Taquilla: 'var(--serie-1)', Cafeteria: 'var(--serie-2)', Eventos: 'var(--serie-3)' };
export const pesos = (n) => `$${Math.round(n || 0).toLocaleString('es-MX')}`;
