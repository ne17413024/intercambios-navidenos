import { Link } from 'react-router-dom';
import LayoutLegal from '../layouts/LayoutLegal.jsx';
import { Correo } from './Privacidad.jsx';
import { RESPONSABLE } from '../utils/legal.js';

export default function Terminos() {
  const responsable = RESPONSABLE || '[responsable sin configurar]';
  return (
    <LayoutLegal titulo="Términos de uso">
      <p>
        Al usar <strong>Intercambios Navideños</strong> (el “sitio”) aceptas estos términos. Si no estás de acuerdo, por
        favor no lo uses.
      </p>

      <h2>1. Qué es el sitio</h2>
      <p>
        Es una herramienta <strong>gratuita</strong> para organizar intercambios de regalos con un sorteo secreto. La
        opera <strong>{responsable}</strong> como proyecto personal y sin fines de lucro. Su código es abierto y se
        distribuye bajo la licencia MIT.
      </p>

      <h2>2. Tu cuenta</h2>
      <ul>
        <li>Para organizar intercambios necesitas una cuenta; para participar no.</li>
        <li>Eres responsable de mantener segura tu contraseña y de la actividad de tu cuenta.</li>
        <li>Puedes eliminar tu cuenta cuando quieras desde Mi perfil.</li>
      </ul>

      <h2>3. Uso correcto</h2>
      <p>Al usar el sitio te comprometes a:</p>
      <ul>
        <li>Agregar como participantes solo a personas que estén de acuerdo en participar.</li>
        <li>
          No publicar contenido ilegal, ofensivo, engañoso o que infrinja derechos de terceros en nombres,
          descripciones, notas o enlaces.
        </li>
        <li>No usar los enlaces de productos para spam, estafas, malware o sitios peligrosos.</li>
        <li>
          No intentar acceder a datos de otros, alterar el sorteo, saturar el servicio ni eludir sus medidas de
          seguridad.
        </li>
      </ul>
      <p>Podemos eliminar contenido o intercambios que incumplan estos términos.</p>

      <h2>4. Enlaces a productos de terceros</h2>
      <p>
        Las ideas de regalo y las listas de deseos pueden incluir enlaces a tiendas y sitios de terceros. Los agregan los
        propios usuarios: no tenemos relación con esas tiendas, no recibimos comisión y no somos responsables de sus
        productos, precios, disponibilidad ni de lo que ocurra al comprar ahí. Revisa siempre a dónde te lleva un enlace
        antes de comprar.
      </p>

      <h2>5. Disponibilidad y sin garantías</h2>
      <p>
        El sitio se ofrece “tal cual”, sin garantías de ningún tipo. Hacemos lo posible por que funcione bien, pero
        puede tener fallas, interrupciones o límites de uso (por ejemplo, de conexiones simultáneas). Guarda tu enlace
        privado: si lo pierdes, nadie puede recuperar tu resultado y el organizador tendría que reiniciar el sorteo.
      </p>
      <p>
        En la medida que lo permita la ley, quien opera el sitio no será responsable por daños derivados de su uso o de
        la imposibilidad de usarlo, incluidos regalos, compras o eventos.
      </p>

      <h2>6. Privacidad</h2>
      <p>
        El tratamiento de tus datos personales se describe en el <Link to="/privacidad">Aviso de privacidad</Link>.
      </p>

      <h2>7. Cambios</h2>
      <p>
        Podemos actualizar estos términos. La versión vigente siempre estará en esta página con su fecha de
        actualización. Podemos modificar o dejar de ofrecer el sitio en cualquier momento.
      </p>

      <h2>8. Ley aplicable y contacto</h2>
      <p>
        Estos términos se rigen por las leyes de los Estados Unidos Mexicanos. Para dudas o reportes escribe a{' '}
        <Correo />.
      </p>
    </LayoutLegal>
  );
}
