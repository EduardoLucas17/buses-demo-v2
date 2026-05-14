from odoo import fields, models


class RapitechAiPlaygroundWizard(models.TransientModel):
    _name = "rapitech.ai.playground.wizard"
    _description = "Asistente para probar el envío a la IA"

    configuration_id = fields.Many2one(
        "rapitech.ai.configuration",
        string="Configuración",
        required=True,
        readonly=True,
    )
    user_message = fields.Text(string="Mensaje de prueba")
    assistant_response = fields.Text(
        string="Respuesta del modelo",
        readonly=True,
    )

    def action_send_to_model(self):
        """Llama a generate_reply y guarda la respuesta; vuelve a abrir este wizard para mostrar el resultado."""
        self.ensure_one()
        reply = self.configuration_id.generate_reply(self.user_message or "")
        self.assistant_response = reply
        return {
            "type": "ir.actions.act_window",
            "name": "Prueba de IA",
            "res_model": self._name,
            "res_id": self.id,
            "view_mode": "form",
            "target": "new",
        }
