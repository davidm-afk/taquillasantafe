import { ES_PRUEBAS } from '../config/firebase';
import { VERSION_LABEL } from '../config/version';

// Franja visible solo en el ambiente de pruebas, para que nadie la confunda con la caja real.
const AmbienteBanner = () => {
  if (!ES_PRUEBAS) return null;
  return (
    <div className="ambiente-banner" role="status">
      AMBIENTE DE PRUEBAS · los datos no son reales · {VERSION_LABEL}
    </div>
  );
};

export default AmbienteBanner;
