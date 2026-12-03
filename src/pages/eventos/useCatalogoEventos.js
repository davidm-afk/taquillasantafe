import { useProductos } from '../../context/ProductosContext';
import { combinarPrecios, staffVendedores } from './calculos';

// Catálogo, precios y listas con los que trabaja Eventos.
// - catalogoEventos incluye paquetes ocultos: un evento ya vendido con un paquete que después se
//   ocultó debe seguir teniendo su precio (antes la lista y los abonos lo veían en $0).
// - preciosEventos es la configuración de Admin (o null = precios por defecto) para los cálculos.
// - precios es esa configuración ya combinada con los valores por defecto, para mostrar etiquetas.
// - vendedores es la lista configurada en Admin (o la lista original si no se ha configurado).
export const useCatalogoEventos = () => {
  const { getByArea, configPrecios, configListas } = useProductos();
  const configurados = (configListas?.vendedores || []).map(v => String(v).trim()).filter(Boolean);
  return {
    catalogoEventos: getByArea('Eventos') || [],
    preciosEventos: configPrecios,
    precios: combinarPrecios(configPrecios),
    vendedores: configurados.length
      ? ['Sin definir', ...configurados.filter(v => v !== 'Sin definir')]
      : staffVendedores,
  };
};
