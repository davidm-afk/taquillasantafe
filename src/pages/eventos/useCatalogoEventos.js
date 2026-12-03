import { useProductos } from '../../context/ProductosContext';

// Catálogo y precios con los que se calcula el dinero de los eventos. Incluye paquetes ocultos:
// un evento ya vendido con un paquete que después se ocultó debe seguir teniendo su precio
// (antes la lista de eventos y los abonos lo veían en $0, y el calendario y el PDF no).
export const useCatalogoEventos = () => {
  const { getByArea, configPrecios } = useProductos();
  return { catalogoEventos: getByArea('Eventos') || [], preciosEventos: configPrecios };
};
