# Documento de Deploy Completo – BookEat en AWS

Este documento detalla, paso a paso y con lujo de detalles, el proceso completo que realizamos para desplegar la plataforma BookEat en AWS, aprovechando los recursos permitidos en AWS Academy. Se describen los servicios utilizados, cómo se comunican, por qué la arquitectura es adecuada, los comandos ejecutados y cómo replicar el despliegue desde cero.

---

## 1. Arquitectura Final

- **Frontend (React SPA)**: alojado como sitio estático en Amazon S3 (website hosting). El navegador carga la SPA desde S3 y todas las llamadas API apuntan al ALB.
- **Backend API + WebSockets**: Node.js (Express + Socket.IO) ejecutándose en instancias EC2 gestionadas por un Auto Scaling Group (ASG) detrás de un Application Load Balancer (ALB). El ASG usa un Launch Template con user data para bootstrap automático.
- **Base de datos**: Amazon RDS for PostgreSQL en subredes privadas. El tráfico se restringe mediante security groups; sólo el SG del backend puede acceder al puerto 5432.
- **Configuración y secretos**: AWS Systems Manager Parameter Store (SSM) almacena las variables de entorno críticas (`DATABASE_URL`, `JWT_SECRET`, `SMTP_*`, `GOOGLE_*`, `FRONTEND_URL`, etc.). El user data las descarga en tiempo de arranque.
- **Artefactos**: un artefacto `.zip` publicado en S3 se usa para provisionar el backend en cada instancia.

### Flujo de comunicación
1. El usuario abre `http://bookeat-frontend-agusr-student.s3-website-us-east-1.amazonaws.com`.
2. La SPA invoca al backend vía `http://student-alb-1348356853.us-east-1.elb.amazonaws.com/api/...`.
3. El ALB enruta a las instancias EC2 (puerto 3001). Health check en `/api/health`.
4. El backend consulta RDS dentro de subred privada usando credenciales y SSL configurados vía SSM.

### Motivaciones para AWS
- Separación de responsabilidades (S3, EC2, RDS) usando servicios administrados.
- Escalabilidad automática y alta disponibilidad vía ALB + ASG.
- Aislamiento de red y seguridad con VPCs, subnets privadas y security groups.
- Reproducibilidad y automatización con CloudFormation (Infra as Code).

---

## 2. Servicios AWS empleando

- Amazon VPC, Subnets públicas/privadas, Route Tables, NAT/IGW.
- Security Groups dedicados (ALB, backend, base de datos).
- Amazon RDS for PostgreSQL 16.3 (Multi-AZ opcional, aquí single).
- EC2 con Launch Template y Auto Scaling Group.
- Application Load Balancer (ALB) + Target Group + Listener.
- AWS Systems Manager Parameter Store.
- Amazon S3 (hosting SPA).
- (Opcional) CloudWatch Logs/Metrics.

---

## 3. Lógica de Infraestructura (CloudFormation templates)

Plantillas ubicadas en `infrastructure/cloudformation/`.

### 3.1 `network.yml`
Crea VPC, subnets públicas/privadas, tablas de ruteo, IGW, NAT opcional y security groups:
```bash
aws cloudformation deploy \
  --region us-east-1 \
  --stack-name bookeat-network \
  --template-file infrastructure/cloudformation/network.yml \
  --parameter-overrides EnvironmentName=student EnableNatGateway=true
```
**Exports**: `student:VpcId`, `student:PublicSubnets`, `student:PrivateSubnets`, `student:AlbSecurityGroupId`, `student:BackendSecurityGroupId`.

### 3.2 `data.yml`
Provisiona RDS PostgreSQL 16.3 en subredes privadas:
```bash
aws cloudformation deploy \
  --region us-east-1 \
  --stack-name bookeat-data \
  --template-file infrastructure/cloudformation/data.yml \
  --parameter-overrides \
      EnvironmentName=student \
      VpcId=vpc-0732f45d85abf08f8 \
      PrivateSubnetIds="subnet-034c94df02220b1bf,subnet-08e5547938add3422" \
      BackendSecurityGroupId=sg-0e03d81a264908e6c \
      DBIdentifier=bookeat-postgres \
      DBName=restaurant_reservations \
      DBUsername=app_user \
      DBPassword=<contraseña>
```
**Outputs**: `DatabaseEndpoint`, `DatabasePort`, `DatabaseSecurityGroupId`.

### 3.3 `config.yml`
Crea parámetros en SSM:
```bash
aws cloudformation deploy \
  --region us-east-1 \
  --stack-name bookeat-config \
  --template-file infrastructure/cloudformation/config.yml \
  --parameter-overrides \
      EnvironmentName=student \
      ParametersPath=/bookeat/student/backend \
      DatabaseUrl=postgres://app_user:<pwd>@bookeat-postgres.clbrri2uhp5e.us-east-1.rds.amazonaws.com:5432/restaurant_reservations \
      JwtSecret=<hex-64> \
      FrontendUrl=http://bookeat-frontend-agusr-student.s3-website-us-east-1.amazonaws.com \
      BackendPort=3001 \
      NodeEnv=production \
      PgSslMode=require \
      DbSslRejectUnauthorized=false \
      SmtpHost=smtp.example.com \
      SmtpPort=587 \
      SmtpUser=example@example.com \
      SmtpPassword=<pwd> \
      SmtpFrom=no-reply@example.com \
      GoogleClientId=placeholder-client-id \
      GoogleClientSecret=placeholder-client-secret \
      GoogleCallbackUrl=http://student-alb-1348356853.us-east-1.elb.amazonaws.com/api/auth/google/callback \
      NotificationsQueueUrl=''
```

### 3.4 `app.yml`
ALB, Target Group, Listener, Launch Template y Auto Scaling Group:
```bash
aws cloudformation deploy \
  --region us-east-1 \
  --stack-name bookeat-app \
  --template-file infrastructure/cloudformation/app.yml \
  --parameter-overrides \
      EnvironmentName=student \
      VpcId=vpc-0732f45d85abf08f8 \
      PublicSubnetIds="subnet-0db40a118ac2807e7,subnet-0914562f1d6cfbf96" \
      PrivateSubnetIds="subnet-034c94df02220b1bf,subnet-08e5547938add3422" \
      AlbSecurityGroupId=sg-045cf2ad66df6ccb4 \
      BackendSecurityGroupId=sg-0e03d81a264908e6c \
      InstanceProfileName=LabInstanceProfile \
      BackendPort=3001 \
      HealthCheckPath=/api/health \
      DesiredCapacity=1 \
      MinCapacity=1 \
      MaxCapacity=2 \
      InstanceType=t3.micro \
      AppArtifactBucket=bookeat-artifacts-agusr-student \
      AppArtifactKey=student.zip \
      SsmParameterPath=/bookeat/student/backend \
      NotificationsTopicArn='' \
      HttpsCertificateArn=''
```
*User Data*:
- Actualiza paquetes y instala git, unzip, rsync, python3, Node.js 20.
- Descarga `student.zip` desde S3, extrae `backend` a `/opt/bookeat/backend`.
- Ejecuta script `render_ssm_env` para crear `.env` desde SSM.
- `npm ci`, `npm run build`, `npm prune --omit=dev`.
- Define `bookeat-backend.service` (systemd) que ejecuta `node dist/index.js`.

### 3.5 `frontend.yml`
Crea un bucket S3 con website hosting (IndexDocument=ErrorDocument=`index.html`):
```bash
aws cloudformation deploy \
  --region us-east-1 \
  --stack-name bookeat-frontend \
  --template-file infrastructure/cloudformation/frontend.yml \
  --parameter-overrides EnvironmentName=student BucketName=bookeat-frontend-agusr-student
```

---

## 4. Artefactos y publicación

### 4.1 Empaquetar backend/frontend para User Data
```bash
mkdir -p /tmp/bookeat-artifact
rsync -a --exclude 'node_modules' --exclude '.git' ./ /tmp/bookeat-artifact/
cd /tmp && zip -r bookeat-$(date +%Y%m%d%H%M).zip bookeat-artifact
aws s3 cp bookeat-YYYYMMDDHHMM.zip s3://bookeat-artifacts-agusr-student/student.zip --region us-east-1
```

### 4.2 Build frontend con API URL correcta
```bash
cd frontend
VITE_API_BASE_URL=http://student-alb-1348356853.us-east-1.elb.amazonaws.com/api npm run build
aws s3 sync dist s3://bookeat-frontend-agusr-student/ --delete --region us-east-1
```
> Se ajustaron componentes (`LocalAuthForm`, `RestaurantDashboard`) para construir rutas con `API_BASE_URL` y evitar peticiones relativas.

---

## 5. Post-deploy en RDS

### 5.1 Instalar psql en la instancia
```bash
aws ssm send-command \
  --region us-east-1 \
  --instance-ids i-047d77f7ccec3eccb \
  --document-name AWS-RunShellScript \
  --comment "Install psql" \
  --parameters commands='["sudo dnf install -y postgresql15"]'
```

### 5.2 Crear DB y aplicar schema + seed
```bash
# Crear DB
aws ssm send-command ... \
  --comment "Create database" \
  --parameters commands='["sudo -u ec2-user PGPASSWORD=<pwd> psql \"sslmode=require host=bookeat-postgres.clbrri2uhp5e.us-east-1.rds.amazonaws.com user=app_user dbname=postgres\" -c \"CREATE DATABASE \\\"restaurant_reservations\\\";\""]'

# Schema
aws ssm send-command ... \
  --comment "Apply schema" \
  --parameters commands='["sudo -u ec2-user PGPASSWORD=<pwd> psql \"sslmode=require host=bookeat-postgres.clbrri2uhp5e.us-east-1.rds.amazonaws.com user=app_user dbname=restaurant_reservations\" -f /opt/bookeat/backend/schema.sql"]'

# Seed (advertencia: puede dar error benigno si se re-ejecuta)
aws ssm send-command ... \
  --comment "Apply seed" \
  --parameters commands='["sudo -u ec2-user PGPASSWORD=<pwd> psql \"sslmode=require host=bookeat-postgres.clbrri2uhp5e.us-east-1.rds.amazonaws.com user=app_user dbname=restaurant_reservations\" -f /opt/bookeat/backend/seed.sql"]'
```

### 5.3 Regenerar `.env` y reiniciar backend
```bash
aws ssm send-command ... \
  --comment "Refresh env" \
  --parameters commands='["sudo /usr/local/bin/render_ssm_env /bookeat/student/backend us-east-1 | sudo tee /opt/bookeat/backend/.env","sudo systemctl restart bookeat-backend"]'
```

---

## 6. Ajustes en la aplicación

- **Backend**:
  - `GET /api/health` para ALB.
  - Métricas Prometheus centralizadas en `src/metrics/prometheus.ts`.
  - Estrategia Google OAuth sólo se habilita si existen variables de entorno.
  - Autenticación unificada con **JWT**: los inicios de sesión (local y Google) devuelven `{ token, user }`. Las rutas protegidas aceptan el token en `Authorization: Bearer ...` y también conservan compatibilidad con sesiones server-side para entornos legacy.
  - Las rutas que consumen el dashboard de restaurantes (`/api/restaurants/reservations`, `/confirm-presence`) validan el rol y emiten eventos Socket.IO (`new_reservation`, `reservation_updated`, `occupancy_update`).

- **Frontend**:
  - Todos los fetch usan `API_BASE_URL` para evitar `Unexpected token '<'`.
  - Redirección tras login con `navigate('/map', { replace: true })`.
  - Se almacena el token JWT en `localStorage`; a partir de ahí Axios y `fetch` lo envían automáticamente en el header `Authorization`.
  - El flujo OAuth lee `?token=` de la URL de regreso y activa `RedirectHandler` para enviar al usuario a `/map`.
  - Socket.IO adjunta el token en `auth.token` al conectarse, permitiendo a los restaurantes recibir eventos en salas dedicadas.
  - Recomendado: en S3 Website Hosting fijar `index.html` como `Index` y `ErrorDocument`.

---

## 7. Autenticación, sesiones y rutas relevantes

### 7.1 Tokens y almacenamiento
- `POST /api/auth/login` y `POST /api/auth/restaurant/login` devuelven `token` (`JWT HS256`) + el objeto `user`.
- El frontend guarda el token en `localStorage` (`bookeat-auth-token`). Al cerrar sesión se borra el valor y se limpian estados locales.
- En Google OAuth el backend redirige a `FRONTEND_URL?token=...&redirect=map`; la SPA captura el token, lo persiste y ejecuta `navigate('/map')`.
- Las funciones helpers `ensureAuthenticated` / `extractAuthUser` permiten aceptar tanto JWT como sesiones tradicionales, por compatibilidad.

### 7.2 Rutas para usuarios (clientes)
- `POST /api/auth/register` – Alta de cuenta (rol `user`).
- `POST /api/auth/login` – Login local, devuelve token.
- `GET /api/auth/me` – Perfil actual, requiere `Authorization`.
- `POST /api/auth/google` – Inicio de OAuth (redirige a Google).
- `GET /api/auth/google/callback` – Callback OAuth; persiste usuario y devuelve token vía querystring.
- `GET /api/restaurants` – Listado general.
- `GET /api/restaurants/:id` – Detalle de restaurante.
- `GET /api/restaurants/:id/availability?date=YYYY-MM-DD` – Disponibilidad (15 min).
- `POST /api/reservations` – Crear reserva (body: `restaurant_id`, `reservation_at` epoch ms, `guests`).
- `GET /api/reservations` – Listado de reservas del usuario.
- `DELETE /api/reservations/:id` – Cancelación.
- WebSocket: al autenticarse, la SPA puede escuchar actualizaciones de ocupación (`occupancy_update`) emitidas por el backend.

### 7.3 Rutas para restaurantes (dashboard)
- `POST /api/auth/restaurant/login` – Login (token + `restaurant_id`).
- `GET /api/restaurants/reservations` – Reservas del restaurante autenticado.
- `PATCH /api/restaurants/reservations/:id/confirm-presence` – Marca asistencia / no-show (`{ present: boolean }`).
- WebSocket: tras iniciar sesión, el frontend emite `join_restaurant_room` con el `restaurant_id`. Eventos:
  - `new_reservation` – incluye `reservation` con datos del usuario.
  - `reservation_updated` – cambia estado de presencia.
  - `occupancy_update` – sincroniza disponibilidad en tiempo real.

### 7.4 Endpoints auxiliares
- `GET /api/health` – Health check para ALB.
- `GET /api/health/socket` – Diagnóstico de Socket.IO (clientes conectados, salas).
- `GET /metrics` – Exporta métricas Prometheus (necesario para labs de observabilidad).

---

## 8. Troubleshooting realizado

- **ALB 502 / Target unhealthy**: revisar logs via `systemctl status` y `journalctl`; regenerar `.env`; confirmar DB, schema y seed; reiniciar servicio.
- **Errores SSL**: setear `PGSSLMODE=require`, `DB_SSL_REJECT_UNAUTHORIZED=false` en SSM.
- **Parse errors en frontend**: se debían a peticiones hacia el bucket; corregido con `API_BASE_URL`.
- **Redirección fallida**: cambio a `navigate('/map')` en `LocalAuthForm`.
 - **401 tras OAuth**: se reemplazó la estrategia basada en cookies por JWT almacenados en la SPA; el backend acepta tokens o sesiones para compatibilidad.

Comandos útiles:
```bash
curl http://student-alb-1348356853.us-east-1.elb.amazonaws.com/api/health
aws elbv2 describe-target-health --target-group-arn arn:aws:elasticloadbalancing:us-east-1:239057530668:targetgroup/student-tg/564371ac7fd726f3
aws ssm send-command ... --parameters commands='["sudo journalctl -u bookeat-backend -n 100 --no-pager"]'
```

---

## 9. Paso a paso para replicar desde cero

1. Configurar AWS CLI (credenciales temporales de AWS Academy).
2. Desplegar `network.yml`; guardar `VpcId`, subnets, SGs.
3. Desplegar `data.yml`; anotar endpoint de RDS.
4. Empaquetar el repositorio en zip y subir a bucket de artefactos.
5. Desplegar `config.yml` con `DATABASE_URL`, secretos y URLs.
6. Desplegar `app.yml` con artefacto y parámetros SSM.
7. Instalar psql, crear DB, aplicar schema y seed, regenerar `.env`.
8. Desplegar `frontend.yml`; compilar SPA con `VITE_API_BASE_URL` del ALB, sincronizar `dist/`.
9. Ajustar `FRONTEND_URL` en SSM si es necesario y reiniciar backend.
10. Validar salud (`/api/health`, navegando al bucket de S3).

---

## 10. Siguientes pasos recomendados

- CloudWatch Agent para logs centralizados.
- Automatizar builds (GitHub Actions / CodeBuild).
- Migrar secretos a Secret Manager/KMS (si hay permisos).
- Ajustar políticas de escalado (`ScaleUpCpuThreshold`, `ScaleDownCpuThreshold`).

---

## 11. Inventario final (deployment student)

- **ALB**: `student-alb-1348356853.us-east-1.elb.amazonaws.com`
- **Target Group**: `arn:aws:elasticloadbalancing:us-east-1:239057530668:targetgroup/student-tg/564371ac7fd726f3`
- **Auto Scaling Group**: `bookeat-app-AutoScalingGroup-wEEroPXJQnll`
- **RDS Endpoint**: `bookeat-postgres.clbrri2uhp5e.us-east-1.rds.amazonaws.com`
- **SSM Base Path**: `/bookeat/student/backend`
- **Artefacto**: `s3://bookeat-artifacts-agusr-student/student.zip`
- **Frontend**: `http://bookeat-frontend-agusr-student.s3-website-us-east-1.amazonaws.com`

---

## 12. Guía rápida para clonar el repo y desplegar (para el equipo)

1. **Clonar el repositorio privado**
   ```bash
   git clone git@github.com:tu-org/BookEat.git
   cd BookEat
   ```

2. **Preparar variables sensibles**
   - Copiar la plantilla de parámetros y completar con los IDs reales (no versionar el archivo generado):
     ```bash
     cp infrastructure/cloudformation/parameters.student.example.json \
        infrastructure/cloudformation/parameters.student.json
     # Editar placeholders (<vpc-id>, subnets, SGs, bucket, etc.)
     ```
   - Cargar (o crear) los parámetros en SSM con `config.yml` si todavía no existen.
   - Mantener `parameters.student.json` fuera del repositorio (`.gitignore` ya lo excluye).

3. **Desplegar la infraestructura (una vez por entorno)**
   ```bash
   # red, base de datos, parámetros, backend, frontend
   aws cloudformation deploy --stack-name bookeat-network  --template-file infrastructure/cloudformation/network.yml  --parameter-overrides EnvironmentName=student EnableNatGateway=true --region us-east-1
   aws cloudformation deploy --stack-name bookeat-data     --template-file infrastructure/cloudformation/data.yml     --parameter-overrides ... --region us-east-1
   aws cloudformation deploy --stack-name bookeat-config   --template-file infrastructure/cloudformation/config.yml   --parameter-overrides ... --region us-east-1
   aws cloudformation deploy --stack-name bookeat-app      --template-file infrastructure/cloudformation/app.yml      --parameter-overrides file://infrastructure/cloudformation/parameters.student.json --region us-east-1
   aws cloudformation deploy --stack-name bookeat-frontend --template-file infrastructure/cloudformation/frontend.yml --parameter-overrides EnvironmentName=student BucketName=<bucket-frontend> --region us-east-1
   ```

4. **Generar y subir el artefacto del backend**
   ```bash
   npm --prefix backend ci
   npm --prefix backend run build   # dist/ se regenera
   mkdir -p /tmp/bookeat-artifact
   rsync -a --exclude 'node_modules' --exclude '.git' ./ /tmp/bookeat-artifact/
   cd /tmp && zip -r bookeat-$(date +%Y%m%d%H%M).zip bookeat-artifact
   aws s3 cp bookeat-YYYYMMDDHHMM.zip s3://<artifact-bucket>/student.zip --region us-east-1
   ```

5. **Forzar un refresh del ASG**
   ```bash
   aws autoscaling start-instance-refresh \
     --auto-scaling-group-name bookeat-app-AutoScalingGroup-wEEroPXJQnll \
     --preferences MinHealthyPercentage=100 \
     --region us-east-1
   ```

6. **Construir y publicar el frontend**
   ```bash
   cd frontend
   VITE_API_BASE_URL=http://student-alb-1348356853.us-east-1.elb.amazonaws.com \
   VITE_SOCKET_URL=http://student-alb-1348356853.us-east-1.elb.amazonaws.com \
   VITE_FRONTEND_BASE_URL=http://bookeat-frontend-agusr-student.s3-website-us-east-1.amazonaws.com \
   VITE_GMAPS_KEY=<tu-clave> \
   npm ci
   npm run build
   aws s3 sync dist s3://bookeat-frontend-agusr-student/ --delete --region us-east-1
   ```

7. **Verificaciones finales**
   - `curl http://student-alb-1348356853.us-east-1.elb.amazonaws.com/api/health`
   - Iniciar sesión local y con Google; validar `/api/auth/me`.
   - Revisar `/api/health/socket` para ver clientes conectados vía websockets.

Con estos pasos, cualquier compañero puede preparar sus parámetros, desplegar los stacks de CloudFormation y publicar tanto backend como frontend sin tocar tus credenciales personales.
