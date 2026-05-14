# Rapitech Mercado Pago

Documentación del módulo **Rapitech Mercado Pago** para Odoo 18: integración con Mercado Pago (Checkout Pro) orientada a Perú (PEN/USD).

---

## Manifest y metadatos del módulo

El manifest define el módulo con datos de la empresa y dependencias:

```python
# -*- coding: utf-8 -*-
{
    'name': 'Rapitech Mercado Pago',
    'version': '18.0.1.0',
    'category': 'Accounting/Payment Providers',
    'sequence': 350,
    'summary': 'Mercado Pago para Perú',
    'description': """
        Integración Mercado Pago solo para Perú.
        - Monedas: PEN y USD. Conversiones con tipos de cambio de Odoo.
        - Checkout Pro: preferencia, init_point, return y webhook.
    """,
    'author': 'Rapid Technologies SAC',
    'website': 'https://www.rapi.tech',
    'depends': ['payment', 'website_sale'],
    'data': [
        'views/payment_mercado_pago_templates.xml',
        'views/payment_provider_views.xml',
        'data/payment_provider_data.xml',
    ],
    'license': 'LGPL-3',
    'auto_install': False,
    'installable': True,
}
```

- **Autor / Web:** Rapid Technologies SAC — https://www.rapi.tech  
- **Dependencias:** `payment` (módulo de pagos de Odoo), `website_sale` (checkout y confirmación en la web).  
- **Categoría:** Proveedores de pago (Accounting).

---

## Resumen de funcionalidad

El módulo añade un **proveedor de pago** “Mercado Pago (Rapitech)” que:

1. En el checkout de la tienda, crea una **preferencia** en la API de Mercado Pago (Checkout Pro) y redirige al usuario a la página de pago de Mercado Pago.
2. Cuando el usuario termina (paga, cancela o falla), Mercado Pago redirige de vuelta a Odoo (**return**). Opcionalmente, Mercado Pago envía notificaciones en tiempo real (**webhook**).
3. Odoo actualiza el estado de la transacción (pendiente, confirmado, error, cancelado) y muestra la página de estado o la confirmación de compra.

Monedas soportadas: **PEN** y **USD**. Otras monedas se convierten a PEN o a la moneda de la compañía según los tipos de cambio de Odoo.

---

## Estructura del módulo

| Ruta | Descripción |
|------|-------------|
| `models/payment_provider.py` | Extiende `payment.provider`: código del proveedor, credenciales (Access Token, Public Key, URL pública), llamadas a la API. |
| `models/payment_transaction.py` | Extiende `payment.transaction`: creación de preferencia, montos/monedas, notificaciones y mapeo de estados. |
| `controllers/mercado_pago.py` | Rutas HTTP: return del usuario, cancelación desde el front, webhook de Mercado Pago. |
| `const.py` | Constantes: monedas, métodos de pago por defecto, mapeo estado MP → Odoo, mensajes de error. |
| `views/payment_provider_views.xml` | Campos extra en el formulario del proveedor (credenciales). |
| `views/payment_mercado_pago_templates.xml` | Plantilla de redirección (form + script) y herencia de confirmación (redirección al carrito si error/cancel). |
| `data/payment_provider_data.xml` | Registro del proveedor y métodos de pago asignados. |

---

## Configuración del proveedor

En **Ajustes → Pagos → Proveedores de pago**, al elegir “Mercado Pago (Rapitech)” se muestran (toda la configuración es desde el formulario del proveedor en Odoo):

- **Access Token:** obligatorio. Token de la aplicación de Mercado Pago.
- **Public Key:** opcional. Clave pública para Payment Brick / SDK en el kiosco.
- **URL pública (return y webhook):** opcional. Base URL pública para las rutas de return y webhook (por ejemplo `https://tu-dominio.com` o una URL ngrok). Si está vacía, se usa la URL base del sitio en Odoo. Si Odoo corre en localhost, Mercado Pago no puede llamar al webhook a localhost; en ese caso indique aquí una URL pública accesible.

---

## Flujo técnico

### 1. Usuario elige “Mercado Pago” en el checkout

- Odoo crea/actualiza una `payment.transaction` y llama a `_get_specific_rendering_values()`.
- El módulo arma el payload de la preferencia (`_mercado_pago_prepare_preference_payload`): referencia, monto, moneda (PEN/USD o convertida), URLs de return (success/pending/failure), `notification_url` (webhook), datos del pagador.
- Se llama a la API: `POST /checkout/preferences`. La respuesta devuelve `init_point` (o `sandbox_init_point` en pruebas).
- Se devuelve a la vista la URL de redirección, los parámetros parseados del query (`url_params` para el formulario) y si es modo prueba (`is_test`).

### 2. Redirección a Mercado Pago

- La plantilla `redirect_form` envía al usuario por GET a la URL de Mercado Pago (Checkout Pro), con los hidden inputs requeridos.
- Un script en `pageshow` detecta si la página se muestra al volver desde Mercado Pago y redirige a `/shop/payment` para evitar quedar en “cargando”.

### 3. Return (usuario vuelve a Odoo)

- Ruta: `/payment/mercado_pago/return` (y `/odoo/payment/mercado_pago/return`).
- Parámetros esperados: `payment_id`, `reference` o `external_reference`, `outcome`.
- Se busca la transacción por `reference`. Si hay `payment_id` válido, se llama a `_handle_notification_data()`. Si no hay pago, se cancela la transacción en borrador/pendiente.
- Redirección: sin `payment_id` → `/shop/payment`; con pago → `/shop/confirmation?order=<id>` (éxito limpia sesión del carrito; fallo también va a confirmación para mostrar el estado).

### 4. Webhook (notificación de Mercado Pago)

- Ruta: `/payment/mercado_pago/webhook/<reference>` (y variante `/odoo/...`).
- **Topic `payment`:** Mercado Pago envía POST con JSON `action` (p. ej. `payment.created`, `payment.updated`) y `data.id` (id del pago). La referencia va en la URL (ej. BUS00037).
- **Topic `merchant_order`:** Mercado Pago envía POST con `topic: merchant_order` y `resource: <URL>` (ej. `https://api.mercadolibre.com/merchant_orders/38570551344`). El controlador hace GET a esa URL, obtiene el array `payments` de la orden y toma el último `payment_id`; luego procesa igual que con topic payment.
- Se llama a `_handle_notification_data()` con `external_reference` y `payment_id`; internamente se consulta `GET /v1/payments/{id}` y se actualiza el estado (pending, done, canceled, error).
- **"Error de pago en Mercado Libre":** si el pago fue rechazado en Mercado Pago (tarjeta, fondos, etc.), la API devuelve estado `rejected` y Odoo marca la transacción en **error** con ese mensaje. Es el comportamiento esperado: el usuario debe reintentar con otro medio o corregir datos.

### 5. Estados de la transacción

- **pending:** estados MP `pending`, `in_process`, `in_mediation`, `authorized`.
- **done:** `approved`, `refunded`.
- **canceled:** `cancelled`, `null`.
- **error:** `rejected`; el mensaje se toma de `ERROR_MESSAGE_MAPPING` según `status_detail` (ej. tarjeta rechazada, datos incorrectos).

---

## Confirmación y carrito (website_sale)

En la página de confirmación de la compra (`/shop/confirmation`), si la transacción queda en **error** o **cancelada**, el módulo hereda la plantilla `website_sale.payment_confirmation_status` y añade:

- Un aviso de “Redirigiendo al carrito en X segundos…” con cuenta atrás de 5 segundos.
- Un enlace “Ir al carrito ahora” a `/shop/cart`.

Así el usuario no se queda en confirmación cuando el pago falló.

---

## Cancelación desde el front (antes de pagar)

Ruta JSON: `/payment/mercado_pago/cancel_draft`. Recibe `reference`. Si existe una transacción en estado `draft` o `pending` con esa referencia, se marca como cancelada. Útil si el usuario cierra la ventana de Mercado Pago sin pagar.

---

## Constantes (`const.py`)

- **Monedas:** `PEN`, `USD` (soportadas y “principales” para conversión).
- **Métodos de pago por defecto:** card, visa, mastercard, tarjeta_mercadopago.
- **Mapeo de estados:** ver tabla anterior; incluye estados de aprobación, pendientes, cancelación y rechazo.
- **Mensajes de error:** textos en español para cada `status_detail` de tarjeta rechazada (número incorrecto, fecha, CVV, fondos insuficientes, etc.).

---

## Archivos de datos

- **payment_provider_data.xml:** Crea el proveedor “Mercado Pago (Rapitech)”, lo asocia al módulo, asigna la vista de redirección (`redirect_form`) y la lista de métodos de pago (tarjeta, transferencia, PayPal y los que se definan en el módulo, p. ej. Yape si existe el registro correspondiente). Si se quita algún método de pago propio, hay que ajustar este XML para no referenciar registros inexistentes.

---

## Resumen para el instalador

1. Instalar el módulo **payment** (y **website_sale** si se usa la tienda).
2. Crear una aplicación en [Mercado Pago Developers](https://www.mercadopago.com.pe/developers) y obtener Access Token (y opcionalmente Public Key).
3. En Ajustes → Pagos, activar el proveedor “Mercado Pago (Rapitech)” y rellenar Access Token y, si aplica, Public Key y URL pública en el formulario del proveedor.
4. Si Odoo está en localhost, usar una URL pública (p. ej. ngrok) para return y webhook.
5. En la tienda, el cliente elegirá “Mercado Pago” y será redirigido a Checkout Pro; al volver, verá el estado del pago o la confirmación, y en caso de error/cancelación será redirigido al carrito en 5 segundos.

Para más detalles de pruebas y entorno, ver **PROBAR_MERCADO_PAGO.md**. Para reutilización del patrón con Izipay u Open Pay, ver **COMPATIBILIDAD_IZIPAY_OPENPAY.md**.
