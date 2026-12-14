import { Link } from 'react-router-dom';
import LayoutLegal from '../layouts/LayoutLegal.jsx';
import { CONTACTO, DOMICILIO, RESPONSABLE } from '../utils/legal.js';

export const Correo = () =>
  CONTACTO ? <a href={`mailto:${CONTACTO}`}>{CONTACTO}</a> : <em>[correo sin configurar]</em>;

export default function Privacidad() {
  const responsable = RESPONSABLE || '[responsable sin configurar]';
  return (
    <LayoutLegal titulo="Aviso de privacidad">
      <p>
        Este aviso explica qué datos personales trata <strong>Intercambios Navideños</strong> (el “sitio”), para qué
        los usa y cómo puedes ejercer tus derechos, conforme a la Ley Federal de Protección de Datos Personales en
        Posesión de los Particulares (México).
      </p>

      <h2>1. Responsable</h2>
      <p>
        El responsable del tratamiento de tus datos es <strong>{responsable}</strong>, persona física que opera este
        sitio de forma gratuita y sin fines de lucro{DOMICILIO ? <>, con domicilio en {DOMICILIO}</> : ''}. Las
        solicitudes y cualquier asunto relacionado con tus datos personales se atienden por correo electrónico en{' '}
        <Correo />.
      </p>

      <h2>2. Qué datos tratamos</h2>
      <h3>Si organizas un intercambio (con cuenta)</h3>
      <ul>
        <li>
          <strong>Nombre y correo electrónico</strong>, para crear y administrar tu cuenta.
        </li>
        <li>
          <strong>Contraseña</strong>, si te registras con correo. La gestiona Firebase Authentication de forma
          cifrada; nosotros nunca la vemos.
        </li>
        <li>
          Si usas <strong>Iniciar sesión con Google</strong>: Google nos comparte tu nombre, correo, identificador de
          cuenta y, en su caso, foto de perfil. Solo guardamos tu nombre y correo en tu perfil.
        </li>
        <li>
          La <strong>fecha y versión</strong> en que aceptaste estos términos y este aviso.
        </li>
        <li>
          Los datos de tus intercambios: nombre, descripción, fecha, presupuesto, ideas de regalo y los{' '}
          <strong>nombres de los participantes</strong> que tú escribes.
        </li>
      </ul>
      <h3>Si participas en un intercambio (sin cuenta)</h3>
      <ul>
        <li>El nombre con el que el organizador te agregó.</li>
        <li>
          Una <strong>sesión anónima</strong> (un identificador aleatorio que no revela quién eres) y material
          criptográfico del sorteo: tu clave pública y tu resultado cifrado, que solo tu dispositivo puede abrir.
        </li>
        <li>
          Tu <strong>lista de deseos</strong>, si decides crearla (enlaces de productos y notas).
        </li>
      </ul>
      <h3>Datos técnicos</h3>
      <p>
        Como cualquier sitio web, los proveedores que lo alojan y le dan servicio reciben datos técnicos de tu conexión
        (dirección IP, navegador, fecha y hora) para poder funcionar y protegerse de abusos. No usamos herramientas de
        analítica, publicidad ni rastreo.
      </p>
      <p>
        No solicitamos datos personales sensibles. Te pedimos no escribir información sensible en las descripciones,
        notas o listas de deseos.
      </p>

      <h2>3. Para qué los usamos</h2>
      <p>Usamos tus datos únicamente para:</p>
      <ul>
        <li>Crear tu cuenta, iniciar sesión y recuperar tu contraseña.</li>
        <li>Crear y administrar intercambios, invitar participantes y realizar el sorteo secreto.</li>
        <li>Mostrar a los participantes las ideas de regalo y las listas de deseos.</li>
        <li>Mantener la seguridad del sitio y prevenir usos indebidos.</li>
      </ul>
      <p>
        <strong>No vendemos, rentamos ni compartimos tus datos con fines comerciales</strong>, y no los usamos para
        publicidad ni para finalidades distintas a las anteriores.
      </p>

      <h2>4. Quién puede ver qué</h2>
      <ul>
        <li>
          <strong>Cada persona solo puede ver su propio resultado.</strong> El sorteo se hace en el dispositivo del
          organizador y el resultado de cada participante se guarda cifrado con una llave que solo tiene esa persona; ni
          la app ni quien opera el sitio guardan o muestran las parejas. La única excepción es voluntaria: si alguien
          pierde su enlace, puedes tocar “Ayudar al organizador” para que solo el organizador vea a quién le regalas y
          pueda deducir el resultado de esa persona. Los detalles técnicos y sus límites están en el documento de
          seguridad del proyecto.
        </li>
        <li>
          Cualquier persona con el enlace del intercambio puede ver su nombre, fecha, presupuesto, ideas de regalo y la
          lista de nombres de participantes.
        </li>
        <li>
          Las <strong>listas de deseos</strong> pueden verlas todos los participantes y el organizador de ese
          intercambio (es necesario para que nadie sepa quién le regala a quién).
        </li>
        <li>Tu correo y tu perfil de organizador solo los ves tú.</li>
      </ul>

      <h2>5. Proveedores que nos ayudan a operar el sitio</h2>
      <p>
        Para funcionar, el sitio usa servicios de terceros que tratan datos por nuestra cuenta (encargados). Algunos de
        sus servidores están fuera de México, principalmente en los Estados Unidos:
      </p>
      <ul>
        <li>
          <strong>Google (Firebase Authentication y Realtime Database)</strong>: cuentas, inicio de sesión y
          almacenamiento de los datos del intercambio.
        </li>
        <li>
          <strong>Netlify</strong>: alojamiento y entrega de las páginas del sitio.
        </li>
        <li>
          <strong>Google Fonts</strong>: tipografías del sitio (tu navegador las descarga de los servidores de Google).
        </li>
      </ul>
      <p>
        Fuera de estos proveedores no transferimos tus datos a terceros, salvo que una autoridad competente lo requiera
        conforme a la ley.
      </p>

      <h2>6. Almacenamiento en tu dispositivo</h2>
      <p>
        No usamos cookies de rastreo. El sitio guarda en tu navegador (almacenamiento local) lo indispensable para
        funcionar: tu sesión de inicio y, como participante, tu enlace privado del intercambio para que puedas volver a
        abrirlo. Puedes quitarlo desmarcando “Recordar en este dispositivo” o borrar todo desde la configuración de tu
        navegador.
      </p>

      <h2>7. Cuánto tiempo conservamos los datos</h2>
      <ul>
        <li>
          Los datos de un intercambio (participantes, sorteo, listas de deseos) se conservan hasta que el organizador
          lo elimina. Podremos eliminar intercambios cuya fecha haya pasado hace más de un año.
        </li>
        <li>
          Tu cuenta y tu perfil se conservan hasta que la eliminas desde <Link to="/perfil">Mi perfil</Link> → “Eliminar
          mi cuenta”, lo que también borra tus intercambios.
        </li>
      </ul>

      <h2>8. Tus derechos (ARCO) y cómo revocar tu consentimiento</h2>
      <p>
        Tienes derecho a <strong>acceder</strong> a tus datos, <strong>rectificarlos</strong>,{' '}
        <strong>cancelarlos</strong> u <strong>oponerte</strong> a su tratamiento, así como a revocar tu
        consentimiento. Muchas de estas acciones puedes hacerlas tú directamente (editar tu perfil, editar o eliminar
        intercambios, vaciar tu lista de deseos o eliminar tu cuenta).
      </p>
      <p>Para cualquier otra solicitud escribe a <Correo /> indicando:</p>
      <ul>
        <li>Tu nombre y un medio para responderte.</li>
        <li>Qué derecho quieres ejercer y sobre qué datos (por ejemplo, el nombre del intercambio).</li>
        <li>Cualquier dato que nos ayude a localizar tu información.</li>
      </ul>
      <p>
        Podremos pedirte información adicional para confirmar tu identidad. Responderemos en los plazos que establece la
        ley. Si consideras que tu derecho no fue atendido, puedes acudir a la autoridad en materia de protección de datos
        personales.
      </p>

      <h2>9. Participantes agregados por un organizador</h2>
      <p>
        Los nombres de los participantes los escribe el organizador. Al hacerlo, el organizador declara que esas personas
        están de acuerdo en participar. Si eres menor de edad, participa con permiso de tu madre, padre o tutor. Si
        alguien te agregó sin tu consentimiento, pídele que te quite o escríbenos.
      </p>

      <h2>10. Cambios a este aviso</h2>
      <p>
        Si este aviso cambia, publicaremos la nueva versión en esta misma página con su fecha de actualización.
      </p>
      <p>
        Consulta también los <Link to="/terminos">Términos de uso</Link>.
      </p>
    </LayoutLegal>
  );
}
