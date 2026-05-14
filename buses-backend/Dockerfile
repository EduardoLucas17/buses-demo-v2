FROM odoo-rapitech:18.0

USER root

COPY ./requirements.txt /requirements.txt
RUN pip3 install -r /requirements.txt --break-system-packages --ignore-installed typing-extensions
RUN rm /requirements.txt
