/**
 * Catálogo de plantillas de WhatsApp de My Strategee.
 * Fuente única: de aquí salen las imágenes, templates.json y el README.
 */
export const APP_URL = 'https://my.strategee.us';
export const FOOTER = 'My Strategee · Strategee Group';

/** Colores de estado sobre la paleta de marca (navy #1b3a5f, teal #0e8aa0, cyan #5bc4d6). */
export const ACCENTS = {
  brand: '#0e8aa0',
  success: '#12a870',
  danger: '#e0483e',
  warning: '#f0a020',
  neutral: '#64748b',
  party: '#8b5cf6',
};

const route = (text, path, example) => ({ type: 'URL', text, url: `${APP_URL}/${path}{{1}}`, example: `${APP_URL}/${path}${example}` });
const fixed = (text, path) => ({ type: 'URL', text, url: `${APP_URL}/${path}` });

export const templates = [
  // ─── Cuenta ────────────────────────────────────────────────
  {
    name: 'ms_invitacion_registro', group: 'Cuenta y acceso', category: 'UTILITY',
    useCase: 'Invitación para completar el registro de empleado (enlace público `/registro/:token`).',
    wired: false,
    image: { icon: 'userPlus', accent: 'brand', chip: 'INVITACIÓN', title: ['Completa tu', 'registro'], subtitle: 'Es rápido y solo lo haces una vez' },
    body: 'Hola 👋\n\nStrategee Group te invita a completar tu registro como colaborador en *My Strategee*.\n\nTendrás que diligenciar tus datos personales y aceptar los términos de uso. Toma *unos 5 minutos*.\n\n_Si no esperabas esta invitación, ignora este mensaje._',
    bodyExamples: [],
    buttons: [route('Completar mi registro', 'registro/', 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4')],
  },
  {
    name: 'ms_registro_recibido', group: 'Cuenta y acceso', category: 'UTILITY',
    useCase: 'Confirma al aspirante que su registro fue recibido y queda en revisión.',
    wired: false,
    image: { icon: 'fileCheck', accent: 'success', chip: 'RECIBIDO', title: ['Registro', 'recibido'], subtitle: 'Lo revisaremos y te avisamos por aquí' },
    body: '¡Gracias, *{{1}}*! ✅\n\nRecibimos tu registro y el equipo de Recursos Humanos lo está revisando.\n\nCuando sea aprobado, te escribiremos por este mismo chat con los pasos para activar tu cuenta.',
    bodyExamples: ['María'],
    buttons: [],
  },
  {
    name: 'ms_bienvenida_contrasena', group: 'Cuenta y acceso', category: 'UTILITY',
    useCase: 'Bienvenida con enlace para crear la contraseña (equivale a `sendWelcomeWithPasswordSetup`, vence en 24 h).',
    wired: false,
    image: { icon: 'userCheck', accent: 'brand', chip: 'CUENTA CREADA', title: ['Te damos la', 'bienvenida'], subtitle: 'Crea tu contraseña y empieza a usar la app' },
    body: '¡Hola, *{{1}}*! 🎉\n\nTu cuenta en *My Strategee* ya está lista. Desde la app gestionas tus solicitudes, vacaciones, capacitaciones y más.\n\nPara activarla, crea tu contraseña con el botón de abajo. El enlace es personal y vence en *24 horas*.\n\n_Si no esperabas este mensaje, ignóralo._',
    bodyExamples: ['María'],
    buttons: [route('Crear mi contraseña', 'auth/set-password?token=', 'f3a9c1d2e4b5a6978877665544332211f3a9c1d2e4b5a697')],
  },
  {
    name: 'ms_restablecer_contrasena', group: 'Cuenta y acceso', category: 'UTILITY',
    useCase: 'Restablecer contraseña (equivale a `sendPasswordReset`, vence en 1 hora).',
    wired: false,
    image: { icon: 'lock', accent: 'warning', chip: 'SEGURIDAD', title: ['Restablece tu', 'contraseña'], subtitle: 'El enlace vence en 1 hora' },
    body: 'Hola, *{{1}}*.\n\nRecibimos una solicitud para restablecer la contraseña de tu cuenta en *My Strategee*.\n\nUsa el botón para elegir una nueva. El enlace vence en *1 hora* y solo funciona una vez.\n\n🔒 Si no fuiste tú, ignora este mensaje: tu contraseña actual no cambiará. Nunca compartas este enlace.',
    bodyExamples: ['María'],
    buttons: [route('Restablecer contraseña', 'auth/reset-password?token=', '9d8c7b6a5f4e3d2c1b0a99887766554433221100aabbccdd')],
  },
  {
    name: 'ms_contrasena_actualizada', group: 'Cuenta y acceso', category: 'UTILITY',
    useCase: 'Aviso de seguridad tras cambiar la contraseña.',
    wired: false,
    image: { icon: 'shield', accent: 'success', chip: 'SEGURIDAD', title: ['Contraseña', 'actualizada'], subtitle: 'Tu cuenta está protegida' },
    body: 'Hola, *{{1}}*.\n\nTe confirmamos que la contraseña de tu cuenta en *My Strategee* se cambió correctamente el *{{2}}*.\n\n🔐 Si no fuiste tú, restablécela de inmediato y avisa a tu administrador.',
    bodyExamples: ['María', '12 de marzo, 3:45 p. m.'],
    buttons: [fixed('Restablecer contraseña', 'auth/forgot-password')],
  },

  // ─── Solicitudes (REQUEST_STATUS_CHANGE) ───────────────────
  {
    name: 'ms_solicitud_aprobada', group: 'Solicitudes', category: 'UTILITY', notificationKey: 'REQUEST_STATUS_CHANGE:APPROVED',
    useCase: 'Una solicitud pasa a APROBADA.', wired: true,
    image: { icon: 'check', accent: 'success', chip: 'APROBADA', title: ['Solicitud', 'aprobada'], subtitle: 'Ya puedes consultar el detalle en la app' },
    body: '¡Buenas noticias, *{{1}}*! 🎉\n\nTu solicitud de *{{2}}* fue *aprobada*.\n\n💬 *Comentario de quien la revisó:*\n_{{3}}_\n\nEn la app encuentras el detalle y el historial.',
    bodyExamples: ['María', 'vacaciones', 'Disfruta tu descanso'],
    variables: ['employeeFirstName', 'requestType', 'reviewerComment'],
    buttons: [route('Ver mis solicitudes', 'employee/', 'requests'), fixed('Nueva solicitud', 'employee/requests/new')],
    buttonSources: ['route'],
  },
  {
    name: 'ms_solicitud_rechazada', group: 'Solicitudes', category: 'UTILITY', notificationKey: 'REQUEST_STATUS_CHANGE:REJECTED',
    useCase: 'Una solicitud pasa a RECHAZADA.', wired: true,
    image: { icon: 'x', accent: 'danger', chip: 'RECHAZADA', title: ['Solicitud', 'no aprobada'], subtitle: 'Revisa el motivo y vuelve a intentarlo' },
    body: 'Hola, *{{1}}*.\n\nTu solicitud de *{{2}}* no fue aprobada en esta ocasión.\n\n💬 *Motivo:*\n_{{3}}_\n\nSi hace falta, puedes crear una nueva solicitud con los ajustes necesarios.',
    bodyExamples: ['María', 'vacaciones', 'Las fechas coinciden con el cierre del proyecto'],
    variables: ['employeeFirstName', 'requestType', 'reviewerComment'],
    buttons: [route('Ver mis solicitudes', 'employee/', 'requests'), fixed('Nueva solicitud', 'employee/requests/new')],
    buttonSources: ['route'],
  },
  {
    name: 'ms_solicitud_cancelada', group: 'Solicitudes', category: 'UTILITY', notificationKey: 'REQUEST_STATUS_CHANGE:CANCELLED',
    useCase: 'Una solicitud pasa a CANCELADA.', wired: true,
    image: { icon: 'ban', accent: 'neutral', chip: 'CANCELADA', title: ['Solicitud', 'cancelada'], subtitle: 'No necesitas hacer nada más' },
    body: 'Hola, *{{1}}*.\n\nTu solicitud de *{{2}}* fue *cancelada*.\n\nNo requiere ninguna acción de tu parte. Si fue un error, puedes registrar una nueva en cualquier momento.',
    bodyExamples: ['María', 'vacaciones'],
    variables: ['employeeFirstName', 'requestType'],
    buttons: [route('Ver mis solicitudes', 'employee/', 'requests'), fixed('Nueva solicitud', 'employee/requests/new')],
    buttonSources: ['route'],
  },

  {
    name: 'ms_solicitud_por_revisar', group: 'Solicitudes', category: 'UTILITY', notificationKey: 'REQUEST_PENDING_REVIEW',
    useCase: 'Un empleado del área registra una solicitud: aviso al encargado del área (no aplica a documentos ni a acumulación de compensados).', wired: true,
    image: { icon: 'fileCheck', accent: 'warning', chip: 'POR REVISAR', title: ['Solicitud', 'por revisar'], subtitle: 'Un empleado de tu área espera tu respuesta' },
    body: 'Hola, *{{1}}*.\n\n*{{2}}* registró una solicitud de *{{3}}* y espera tu respuesta.\n\nEntra a *Gestionar Solicitudes* para aprobarla o rechazarla.',
    bodyExamples: ['Ana', 'Estefanía Lara', 'vacaciones'],
    variables: ['employeeFirstName', 'requesterName', 'requestType'],
    buttons: [route('Gestionar solicitudes', 'employee/', 'manage-requests')],
    buttonSources: ['route'],
  },

  // ─── Capacitaciones ────────────────────────────────────────
  {
    name: 'ms_capacitacion_nueva', group: 'Capacitaciones', category: 'UTILITY',
    useCase: 'Evento `training.activated` / `training.assigned` (capacitación opcional).', wired: false,
    image: { icon: 'book', accent: 'brand', chip: 'CAPACITACIÓN', title: ['Nueva', 'capacitación'], subtitle: 'Aprende a tu ritmo desde la app' },
    body: 'Hola, *{{1}}*.\n\nTienes una nueva capacitación disponible en My Strategee:\n\n📚 *{{2}}*\n\nTómala a tu ritmo desde la sección *Capacitaciones*.',
    bodyExamples: ['María', 'Seguridad de la información'],
    buttons: [route('Ir a capacitaciones', 'employee/', 'trainings')],
  },
  {
    name: 'ms_capacitacion_obligatoria', group: 'Capacitaciones', category: 'UTILITY',
    useCase: 'Evento `training.activated` con `isMandatory = true`.', wired: false,
    image: { icon: 'alert', accent: 'warning', chip: 'OBLIGATORIA', title: ['Capacitación', 'obligatoria'], subtitle: 'Debes completarla para seguir usando la app' },
    body: 'Hola, *{{1}}*.\n\n⚠️ Tienes una capacitación *obligatoria* pendiente:\n\n📚 *{{2}}*\n\nDebes completarla para continuar usando la aplicación. Fecha límite: *{{3}}*.\n\nSolo toma unos minutos.',
    bodyExamples: ['María', 'Seguridad de la información', '30 de marzo'],
    buttons: [route('Completar ahora', 'employee/', 'trainings')],
  },

  // ─── Casos para mostrar el alcance (sin evento aún) ────────
  {
    name: 'ms_documento_listo', group: 'Demostración', category: 'UTILITY',
    useCase: 'Solicitud DOCUMENT aprobada: envía la carta o certificado como PDF adjunto.', wired: false,
    header: { format: 'DOCUMENT', sample: 'Carta_laboral.pdf' },
    body: 'Hola, *{{1}}*.\n\nTu *{{2}}* ya está lista y va adjunta a este mensaje en PDF.\n\nTambién puedes consultarla cuando quieras desde *Mis solicitudes*.',
    bodyExamples: ['María', 'carta laboral'],
    buttons: [route('Ver mis solicitudes', 'employee/', 'requests')],
  },
  {
    name: 'ms_feliz_cumpleanos', group: 'Demostración', category: 'MARKETING',
    useCase: 'Saludo de cumpleaños con acceso a la solicitud del día de cumpleaños (Meta lo trata como marketing).', wired: false,
    image: { icon: 'gift', accent: 'party', chip: 'CUMPLEAÑOS', title: ['¡Feliz', 'cumpleaños!'], subtitle: 'De parte de todo el equipo Strategee' },
    body: '🎂 ¡Feliz cumpleaños, *{{1}}*!\n\nTodo el equipo de Strategee Group te desea un día lleno de alegría.\n\nRecuerda que puedes solicitar tu *día de cumpleaños* desde la app.',
    bodyExamples: ['María'],
    buttons: [fixed('Solicitar mi día', 'employee/requests/new')],
  },
  {
    name: 'ms_alerta_ido', group: 'Demostración', category: 'UTILITY',
    useCase: 'El IDO del empleado queda por debajo del límite de su cargo.', wired: false,
    image: { icon: 'activity', accent: 'warning', chip: 'IDO', title: ['Tu IDO está', 'bajo el límite'], subtitle: 'Revisa tus indicadores en el panel' },
    body: 'Hola, *{{1}}*.\n\nTu IDO actual es *{{2}}%* y el límite requerido para tu cargo es *{{3}}%*.\n\nTe recomendamos revisar tus indicadores para volver a cumplir el requisito.',
    bodyExamples: ['María', '82', '85'],
    buttons: [route('Ver mi IDO', 'employee/', 'dashboard')],
  },
];
