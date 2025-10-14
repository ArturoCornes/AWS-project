# BookEat – Full‑Stack Project (Uruguay)

> **Stack**: Node.js + Express · PostgreSQL · React + Vite · Google Maps · Socket.io · Docker Compose

## Características Principales

- **Visualización de Restaurantes**: Mapa interactivo con Google Maps para ver y seleccionar restaurantes
- **Sistema de Reservas**: Crear reservaciones eligiendo fecha, hora y número de personas
- **Actualizaciones en Tiempo Real**: Las reservas se muestran instantáneamente en el panel de control del restaurante mediante WebSockets
- **Autenticación Dual**: Sistema de acceso para clientes (con Google OAuth) y para restaurantes (con credenciales)
- **Panel de Control para Restaurantes**: Gestión de reservas con notificaciones en tiempo real
- **Notificaciones por Email**: Confirmaciones automáticas de reserva

## Instrucciones completas para ejecutar el proyecto localmente

### 1. Clonar el repositorio

```bash
git clone <url-del-repo>
cd restaurant_reservations
```

### 2. Instalar Docker y Docker Compose

Este proyecto utiliza Docker para facilitar la configuración. Descarga e instala:
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)

Asegúrate de que Docker esté funcionando antes de continuar.

### 3. Crear los archivos de entorno `.env`

Los archivos `.env` contienen variables sensibles y NO están incluidos en el repositorio. Puedes usar los ejemplos incluidos para acelerar la configuración:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

#### backend/.env

Completa los valores necesarios en `backend/.env` (consulta los comentarios del archivo para más opciones). Las claves más importantes son:

- `DATABASE_URL` o las variables `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`: conexión a PostgreSQL (en AWS se generan automáticamente mediante RDS + Secrets Manager).
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`: credenciales OAuth 2.0 creadas en [Google Cloud Console](https://console.cloud.google.com/apis/credentials).
- `JWT_SECRET`: string aleatorio para firmar los JWT.
- `FRONTEND_URL`: URL base del frontend (por defecto `http://localhost:5173`).
- `NOTIFICATIONS_QUEUE_URL`: dejar vacío durante el desarrollo local; en AWS lo completa automáticamente la infraestructura para usar SQS + Lambda. Cuando la cola no está configurada, el backend usa SMTP como fallback (variables `SMTP_*`).

#### frontend/.env

El archivo de ejemplo `frontend/.env.example` incluye todas las claves disponibles:

- `VITE_API_BASE_URL`: URL base de la API (por defecto `http://localhost:3001`).
- `VITE_SOCKET_URL`: endpoint del WebSocket (por defecto coincide con la API).
- `VITE_FRONTEND_BASE_URL`: URL propia del frontend (necesaria para redirecciones después de logout y para Google OAuth en producción).
- `VITE_GMAPS_KEY`: API key de Google Maps (obligatoria para renderizar el mapa).

### 4. Instalar dependencias (opcional, solo si quieres correr sin Docker)

Si prefieres correr el backend o frontend fuera de Docker, instala las dependencias manualmente:

```bash
cd backend
npm install
cd ../frontend
npm install
```

### 5. Levantar el proyecto con Docker Compose

Desde la raíz del proyecto:

```bash
docker-compose up --build
```

Esto creará y levantará todos los servicios:
- Backend (API + WebSocket): http://localhost:3001
- Frontend (React): http://localhost:5173
- Base de datos PostgreSQL
- pgAdmin: http://localhost:5050 (usuario `admin@pg.com`, pass `admin`)

### 6. Acceso a la aplicación

- Frontend: http://localhost:5173
- API + WebSocket: http://localhost:3001
- pgAdmin: http://localhost:5050

### 7. Flujo de la aplicación

#### Para Clientes (Usuarios):
1. Inicia sesión con tu cuenta de Google
2. Explora restaurantes en el mapa
3. Selecciona un restaurante y realiza una reserva
4. Recibe confirmación por email de tu reserva

#### Para Restaurantes:
1. Inicia sesión en `/restaurant/login` con tus credenciales de restaurante
2. Accede al panel de administración
3. Visualiza y gestiona las reservas en tiempo real
4. Confirma la asistencia de los clientes

### 8. Ejecutar Pruebas

Para ejecutar las pruebas automatizadas del backend (asumiendo que tienes un script `test` en `backend/package.json`):

```bash
cd backend
npm install # Si aún no lo has hecho y no usas Docker para pruebas
npm test
```

### 9. Monitoreo con Grafana (+ Prometheus)

El backend expone métricas en el endpoint /metrics gracias al paquete prom-client.
Docker Compose incluye servicios adicionales para recopilar y visualizar esas métricas:

```bash
prometheus:
  image: prom/prometheus
  volumes:
    - ./prometheus:/etc/prometheus/
  command:
    - '--config.file=/etc/prometheus/prometheus.yml'
  ports:
    - "9090:9090"

grafana:
  image: grafana/grafana
  environment:
    - GF_SECURITY_ADMIN_USER=admin
    - GF_SECURITY_ADMIN_PASSWORD=admin
  volumes:
    - ./grafana/provisioning:/etc/grafana/provisioning
    - ./grafana/dashboards:/etc/grafana/dashboards
  ports:
    - "3000:3000"
```

Prometheus consulta periódicamente el endpoint /metrics para almacenar las métricas.
Grafana se conecta a Prometheus (configuración en grafana/provisioning/datasources/prometheus.yml) y ofrece paneles listos para usar (carpeta grafana/dashboards/).

Cuando levantas el proyecto con docker-compose up --build, además de backend, frontend y base de datos, también se inician los servicios de Prometheus (http://localhost:9090) y Grafana (http://localhost:3000) para supervisar el rendimiento de la aplicación.

### 10. Notas sobre archivos ignorados (`.gitignore`)
- Los archivos `.env`, `node_modules/`, `logs/`, y carpetas de configuración/editor no estarán presentes al clonar el repo.
- Debes crear los `.env` manualmente (ver paso 3).
- Las carpetas `node_modules/` se generan automáticamente al correr `npm install` (o al usar Docker).

### 11. Estructura de carpetas
```
backend/                → Contiene la lógica del servidor Node.js + Express.
├── src/
│   ├── controllers/    → Manejadores de lógica para las rutas (ej. reservations.controller.ts).
│   ├── db.ts           → Configuración de la conexión a la base de datos PostgreSQL.
│   ├── index.ts        → Punto de entrada principal del servidor backend.
│   ├── routes/         → Definición de las rutas de la API (ej. auth.ts, reservations.ts).
│   ├── sockets/        → Lógica para WebSockets (ej. occupancySocket.ts para actualizaciones en tiempo real).
│   ├── types/          → Definiciones de tipos TypeScript personalizadas.
│   └── utils/          → Utilidades compartidas (ej. auth.ts para autenticación, mailer.ts para envío de correos).
├── Dockerfile          → Define el entorno Docker para el backend.
├── jest.config.js      → Configuración para el framework de pruebas Jest.
├── package.json        → Dependencias y scripts del backend.
├── schema.sql          → Esquema SQL para la creación inicial de tablas en la base de datos.
├── seed.sql            → Script SQL para poblar la base de datos con datos iniciales.
└── test/               → Contiene los archivos de pruebas (ej. restaurants.test.ts).

frontend/               → Contiene la aplicación cliente React + Vite.
├── public/             → Archivos estáticos (imágenes, sonidos, etc.)  
├── src/
│   ├── assets/         → Recursos estáticos como imágenes o iconos
│   ├── components/     → Componentes reutilizables de React (ej. LoginButton.tsx, Map.tsx).
│   ├── hooks/          → Hooks personalizados de React (ej. useAuth.ts, useSocket.ts).
│   ├── styles/         → Archivos de estilo CSS/SCSS
│   ├── App.tsx         → Componente raíz de la aplicación React.
│   ├── main.tsx        → Punto de entrada de la aplicación React, donde se renderiza App.tsx.
│   └── theme/          → Configuración del tema de la interfaz (ej. temaPrincipal.ts).
├── index.html          → Archivo HTML principal que sirve como plantilla para la aplicación Vite.
├── package.json        → Dependencias y scripts del frontend.
└── vite.config.ts      → Archivo de configuración para Vite.

docker-compose.yml      → Orquesta los servicios de Docker (backend, frontend, base de datos, pgAdmin).
README.md               → Este archivo de documentación.
```

---

## Despliegue en AWS

La carpeta `infrastructure/` contiene todo lo necesario para desplegar BookEat en AWS utilizando CloudFormation. El stack incluye:

- **VPC** con subredes públicas/privadas, NAT Gateway y tablas de ruteo dedicadas.
- **ECS sobre EC2 con Auto Scaling**: el backend se ejecuta como servicio ECS (`awsvpc`) detrás de un Application Load Balancer.
- **Amazon RDS for PostgreSQL**: instancia administrada en subredes privadas con credenciales almacenadas en Secrets Manager.
- **Canal de notificaciones asíncronas**: SQS + Lambda + SES envían correos de confirmación/cancelación. El backend sólo encola el evento; si la cola no existe (ej. en local) vuelve automáticamente al modo SMTP tradicional.
- **S3 + CloudFront** para servir el frontend como sitio estático y distribuirlo globalmente.
- **CloudWatch Logs** para ECS, Lambda y el runtime de contenedores.

### Qué se implementó y por qué

- **Variables de entorno parametrizables en backend y frontend**: facilitamos que las URLs de API/WebSocket, credenciales de Google y secretos sensibles se inyecten desde CloudFormation/Secrets Manager. Esto permite mover la aplicación entre entornos (local, staging, producción) sin modificar código.
- **Notificaciones desacopladas con SQS + Lambda + SES**: en vez de enviar correos directamente desde el backend, ahora se publican mensajes en una cola. Una Lambda procesadora arma el correo y lo envía con SES. Esto mejora la resiliencia (reintentos automáticos, DLQ), reduce la carga del backend y evita almacenar credenciales SMTP en contenedores.
- **Dockerfiles de producción**: los nuevos multi-stage builds generan imágenes pequeñas y reproducibles, preparadas para ECS. Incluyen `npm ci`, compilación de TypeScript/Vite y health checks para que el ALB/EC2 Auto Scaling detecten fallos.
- **CloudFormation integral**: describimos toda la infraestructura (red, seguridad, RDS, ECS, SQS, Lambda, S3/CloudFront) como código. Esto permite recrear el entorno completo con un único comando, versionar los cambios y cumplir con buenas prácticas de IaC.
- **Scripts de despliegue**: automatizamos la subida de imágenes a ECR y la publicación del frontend en S3/CloudFront, minimizando pasos manuales y errores.
- **Documentación actualizada**: el README detalla cómo provisionar la infraestructura, por qué cada componente es necesario en AWS y qué configuraciones externas (Google OAuth, SES) hay que ajustar.

### Requisitos previos

- AWS CLI configurada (`aws configure`) con permisos para crear recursos IAM, ECS, RDS, SQS, Lambda y CloudFront.
- Docker instalado para construir y publicar la imagen del backend.
- Cuenta de Amazon SES en la misma región con el remitente (`EmailSender`) verificado.
- Credenciales de Google OAuth y Google Maps ajustadas al dominio público que vayas a usar.

### 1. Construir y publicar la imagen del backend

```bash
# Variables esperadas: AWS_ACCOUNT_ID, AWS_REGION (opcional), REPO_NAME (opcional)
AWS_ACCOUNT_ID=123456789012 AWS_REGION=us-east-1 \
  ./infrastructure/scripts/push-backend-image.sh

# Salida: <account>.dkr.ecr.<region>.amazonaws.com/bookeat-backend:<tag>
```

Anota la URI: será el valor del parámetro `BackendImage` en CloudFormation.

### 2. Desplegar la infraestructura con CloudFormation

Personaliza `infrastructure/cloudformation/parameters.example.json` y despliega:

```bash
aws cloudformation deploy \
  --stack-name bookeat \
  --template-file infrastructure/cloudformation/main.yaml \
  --parameter-overrides file://infrastructure/cloudformation/parameters.example.json \
  --capabilities CAPABILITY_NAMED_IAM
```

Parámetros clave:

- `BackendImage`: URI generada en el paso anterior.
- `FrontendUrl`: URL pública que apuntará al CloudFront (o a tu dominio personalizado).
- `GoogleClientId`, `GoogleClientSecret`, `GoogleCallbackUrl`, `JwtSecret`, `EmailSender`.
- El resto tiene valores por defecto (CIDR, tipos de instancia, límites de Auto Scaling, etc.).

Al finalizar, revisa los *Outputs* del stack. Obtendrás:

- DNS del Application Load Balancer del backend.
- Endpoint de RDS.
- URL/ARN de la cola SQS.
- ARN de la Lambda de notificaciones.
- Nombre del bucket S3, dominio de CloudFront e ID de la distribución.

### 3. Publicar el frontend

```bash
STACK_NAME=bookeat AWS_REGION=us-east-1 \
  ./infrastructure/scripts/deploy-frontend.sh
```

El script construye el frontend (Vite), sincroniza `frontend/dist/` con el bucket S3 generado por el stack e imprime el dominio/ID de CloudFront para posteriores invalidaciones.

### 4. Tareas posteriores al despliegue

- Configura un dominio propio (Route 53 + ACM) y actualiza `FrontendUrl`/`GoogleCallbackUrl` si corresponde; el stack puede redeployarse con nuevos parámetros.
- Registra el nuevo dominio en Google Cloud Console dentro de las credenciales OAuth.
- Asegúrate de que SES esté fuera del sandbox o verifica las direcciones de destino.
- Para obtener las credenciales de RDS desde Secrets Manager:

  ```bash
  aws secretsmanager get-secret-value \
    --secret-id $(aws cloudformation describe-stacks --stack-name bookeat \
      --query "Stacks[0].Outputs[?OutputKey=='DBCredentialsSecret'].OutputValue" \
      --output text)
  ```

- Ajusta `AllowedCidrIngress` si deseas restringir el acceso al ALB a IPs concretas.
- Revisa los logs en CloudWatch (`/ecs/<env>/backend` y `/aws/lambda/<env>-reservation-email`).

---

## Arranque rápido (dev)

```bash
# 1. Clonar este repo
git clone <url>
cd restaurant-reservations

# 2. Crear archivo .env (ver instrucciones arriba)
# Completar GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET con credenciales OAuth 2.0
# Obtener API key de Google Maps y añadirla en frontend/.env: VITE_GMAPS_KEY=***

# 3. Levantar todo con Docker
docker-compose up --build
```

## Funcionalidades Implementadas

1. **Hito 1** – Mapa con markers desde DB ✅
   - Integración con Google Maps API
   - Visualización de restaurantes en el mapa
   - Información detallada al seleccionar un restaurante
   - Notificaciones por email para confirmación de reservas
   - Login de usuarios vía Google OAuth
   

2. **Hito 2** – Crear reservas y Sistema de Notificaciones ✅  
   - Sistema de reservas para clientes
   - Panel de administración para restaurantes
   - Actualizaciones en tiempo real vía WebSockets
   - Autenticación y Gestión de Usuarios 
   - Login de restaurantes con credenciales
   - Permisos diferenciados según el rol
   - Estado visual de la conexión WebSocket

4. **Hito 3** – Filtros, buscador, monitoreo y mejoras  ✅ 
    - Campo de búsqueda por nombre de restaurantes
    - Sistema de filtros para seleccionar por categorías
    - Búsqueda por disponibilidad (fecha y hora)
    - Monitoreo con Prometheus y Grafana
    - Añadir al calendario de Google la reserva hecha via mail
