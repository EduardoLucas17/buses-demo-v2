# PRD — Backend de venta de pasajes en bus (módulo Odoo)

**Tipo de documento:** Product Requirements Document (PRD)  
**Estado:** borrador inicial  
**Alcance actual:** definición de requisitos para la **primera fase: backend** (sobre lógica previa existente + **módulo Odoo**).

---

## 1. Resumen ejecutivo

Se necesita un **backend** orientado a la **venta de pasajes de bus**, integrado como **módulo de Odoo**. El sistema debe modelar **buses configurables** (pisos, asientos y distribución por filas), **viajes con múltiples horarios hacia un mismo destino**, y **ventas de ida** o **ida y vuelta**, permitiendo **elegir asiento y horario en cada tramo**.

Este documento divide los requisitos en **bloques pequeños** para facilitar implementación, pruebas y trazabilidad.

---

## 2. Contexto y premisas

| Premisa | Descripción |
|--------|-------------|
| Lógica previa | Existe **lógica o modelo de negocio ya definido** en el proyecto; el backend **no parte de cero conceptualmente**, sino que **se apoya y extiende** esa base. |
| Plataforma | Implementación como **módulo Odoo** (modelos, vistas, reglas de negocio, API si aplica). |
| Frontend actual | La app tipo kiosco puede consumir el backend en fases posteriores; este PRD **prioriza el backend**. |

---

## 3. Objetivos del producto (backend)

1. **Configurar buses** con uno o dos pisos, cantidad de asientos y **patrón de distribución por fila** (pasillo).
2. **Gestionar oferta de viajes**: mismos destino/origen con **varios horarios de salida**.
3. **Vender pasajes** en modalidad **solo ida** o **ida y vuelta**, con **asiento y horario configurables por tramo**.
4. Mantener datos **consistentes** (disponibilidad de asientos, no doble reserva del mismo asiento en el mismo viaje).

---

## 4. Glosario breve

| Término | Significado |
|--------|-------------|
| **Piso** | Nivel del bus (inferior / superior). |
| **Fila** | Fila transversal del bus; a cada lado del pasillo puede haber 1 o 2 asientos según configuración. |
| **Pasillo** | Separación entre bloques de asientos en una fila. |
| **Patrón de fila** | Por ejemplo “2 | pasillo | 2”, “2 | pasillo | 1”, “1 | pasillo | 2”. |
| **Viaje / salida** | Instancia concreta: ruta + fecha/hora + vehículo (o plantilla de vehículo). |
| **Tramo** | Un segmento de un billete (ej. ida = un tramo; ida y vuelta = dos tramos). |

---

## 5. Requisitos funcionales (detalle)

### 5.1 Configuración de buses

#### 5.1.1 Pisos del bus

- El bus debe poder definirse con **1 piso** o **2 pisos**.
- Cada piso se configura de forma **independiente** (asientos y filas).

**Criterio de aceptación:** un registro de bus permite elegir “un piso” / “dos pisos” y el sistema solo exige configuración para los pisos activos.

#### 5.1.2 Cantidad de asientos por piso

- El número total de asientos por piso es **configurable** (ejemplo citado: **primer piso 40 asientos**).
- La suma de asientos resultantes de la **plantilla de filas** debe ser **coherente** con la configuración (validación o generación automática según diseño técnico).

**Criterio de aceptación:** se puede definir al menos un escenario tipo “piso 1 = 40 asientos” sin contradicciones en el modelo de datos.

#### 5.1.3 Distribución por fila (pasillo)

- Por **fila**, se debe poder indicar cuántos asientos hay a cada lado del pasillo.
- Patrones esperados (ejemplos):
  - **2 — pasillo — 2** (dos asientos, pasillo, dos asientos).
  - **2 — pasillo — 1** (dos asientos, pasillo, un asiento).
  - **1 — pasillo — 2** (un asiento, pasillo, dos asientos).
- Debe ser posible **combinar distintos patrones** en filas consecutivas para aproximar el layout real del bus.

**Criterio de aceptación:** el modelo permite describir filas heterogéneas (no solo un patrón global rígido para todo el piso).

#### 5.1.4 Identificación de asientos

- Cada asiento debe tener identificación **única dentro del bus** (y por piso), apta para mostrar en UI y para reservas (ej. número/código lógico).

---

### 5.2 Rutas, destinos y horarios

#### 5.2.1 Relación origen – destino

- Debe existir el concepto de **ruta** o par **origen / destino** (según convención Odoo existente o la que se defina en el módulo).

#### 5.2.2 Múltiples horarios para el mismo destino

- Para un mismo **origen y destino**, puede haber **varios horarios de salida** (ej. 08:00, 14:00, 22:00).
- Cada horario representa una **oferta de viaje** distinta (capacidad y ocupación propias).

**Criterio de aceptación:** se pueden listar al menos tres salidas el mismo día para la misma ruta sin duplicar la definición de ruta.

#### 5.2.3 Asignación de bus a la salida

- Cada salida (viaje concreto) debe poder asociarse a un **bus** (configuración de asientos conocida) para calcular **disponibilidad**.

*(Detalle técnico: si un mismo bus físico hace varias salidas en cadena, queda como evolución; el PRD solo exige coherencia por salida.)*

---

### 5.3 Venta de pasajes

#### 5.3.1 Modalidad solo ida

- El usuario puede comprar **solo ida**: elige **ruta**, **horario de ida** y **asiento** entre los libres para esa salida.

#### 5.3.2 Modalidad ida y vuelta

- El usuario puede comprar **ida y vuelta**:
  - Debe configurar **el tramo de ida** (horario + asiento).
  - Debe configurar **el tramo de vuelta** (horario + asiento), de forma **independiente** (horarios distintos permitidos; asientos distintos permitidos).

**Criterio de aceptación:** un mismo pedido/venta puede contener dos tramos con selección independiente de horario y asiento.

#### 5.3.3 Reglas de negocio mínimas

- No se puede vender el **mismo asiento** dos veces para la **misma salida** (mismo viaje instanciado).
- La venta debe registrar **qué asiento** corresponde a **qué tramo** (ida / vuelta).

---

## 6. Requisitos no funcionales (inicial)

| Área | Requisito |
|------|-----------|
| **Auditoría** | Registrar fecha/usuario de venta en Odoo según estándares del módulo. |
| **Consistencia** | Operaciones de venta/reserva deben evitar condiciones de carrera en asientos (estrategia a definir en diseño técnico: transacción, bloqueo, etc.). |
| **Integración** | API REST/XML-RPC de Odoo o endpoints del módulo según necesidad del frontend en fases posteriores. |

---

## 7. Fuera de alcance (por ahora)

- Pagos online detallados (pasarela, conciliación bancaria) — solo mención si ya existe en Odoo.
- Cancelaciones, cambios de fecha y políticas de reembolso.
- Multimoneda y impuestos detallados (salvo que sean obligatorios desde el primer día en tu Odoo).

---

## 8. Dependencias y orden sugerido de construcción

1. **Modelo de bus**: pisos, filas, patrones, asientos.  
2. **Rutas y salidas**: origen/destino, horarios múltiples, vinculación a bus.  
3. **Inventario de asientos** por salida (derivado del bus + reservas).  
4. **Venta**: ida, luego ida+vuelta con dos tramos configurables.

---

## 9. Preguntas abiertas (para siguiente iteración del PRD)

- ¿La “lógica previa existente” está en este repo, en otro sistema o solo documentada?
- ¿Los horarios son recurrentes (plantilla semanal) o solo fechas puntuales?
- ¿Un billete de ida y vuelta exige **mismo origen/destino invertido** en la vuelta o rutas multi-parada?
- Normativa de numeración de asientos (¿continúa entre pisos o reinicia por piso?).

---

## 10. Historial de documento

| Versión | Fecha | Cambios |
|---------|-------|---------|
| 0.1 | (inicial) | PRD inicial con buses, filas, ida/vuelta, múltiples horarios, módulo Odoo |
