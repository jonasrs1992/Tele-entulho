# Navegação local de Sapiranga

O guia do motorista desenha o trajeto no próprio Tele Entulho. A rota é uma sugestão baseada no mapa local. Não há dados de trânsito ao vivo, de obras recentes ou de todos os limites de altura, largura e carga. Não existe validação de trajeto para um veículo específico. Confira a sinalização e as condições da via antes de prosseguir.

## Fonte e licença

A base derivada [vias-9.json](./vias-9.json) é distribuída sob a [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Dados © [colaboradores do OpenStreetMap](https://www.openstreetmap.org/copyright), extração da Região Sul em 31 de dezembro de 2026 por [Geofabrik](https://download.geofabrik.de/south-america/brazil/sul.html). A base legível por máquina também está disponível no [site do aplicativo](https://jonasrs1992.github.io/Tele-entulho/navegacao/vias-9.json). A localização de endereços e os bairros continuam usando a base local do aplicativo, incluindo dados do IBGE.

## Reprodução

Use Python 3.10 ou superior com o pacote osmium e a ferramenta osmium-tool. Na pasta navegacao, com o arquivo regional da data indicada, execute os comandos abaixo.

```sh
osmium extract -b -51.095,-29.73,-50.901,-29.520 sul-261231.osm.pbf -o local.osm.pbf
python3 extrair.py local.osm.pbf vias-9.json 2026-12-31
node --test rotas.test.cjs
```

O recorte cobre Sapiranga e trechos vizinhos. As vias nas bordas terminam no limite dos dados disponíveis. O conversor elimina acessos privados, barreiras, vias impróprias e restrições conhecidas dos tipos tratados pelo código. Guarda trechos bloqueados para desenhar as ruas e evitar deslocar artificialmente um ponto restrito para uma via próxima. Trata os sentidos de circulação e restrições de conversão com uma via ou um nó intermediário. Uma nova extração exige revisão das regras, das restrições e dos testes antes da publicação.

Em `nodes`, cada par representa longitude e latitude em milionésimos de grau, relativas a −51 e −29,64°. Cada linha de `ways` identifica via, nome, classe, indicadores, velocidade para estimativa e sequência de nós. Os indicadores são mão única (1), rotatória (2), piso não pavimentado (4), acesso (8) e bloqueio (16). Em `rules`, cada linha contém origem, intermediário, destino, exclusividade e tipo de intermediário. Identificadores são locais a esta extração.

## Funcionamento

O algoritmo A* considera o segmento de entrada ao escolher a próxima conversão e penaliza trajetos por vias de menor porte ou sem pavimentação. As estimativas usam distâncias, classe das ruas e conversões. O guia mostra uma linha pontilhada entre o fim da via e o ponto cadastrado quando existe um afastamento. A linha pontilhada não indica um acesso liberado.

O GPS do serviço continua cuidando do compartilhamento com a administração. O cálculo do caminho acontece no aparelho e dispensa o envio de coordenadas para um serviço de rotas. A ordem precisa de internet para iniciar e o acompanhamento depende da conexão. Quando o mapa não cobre uma das pontas ou não encontra acesso, a ordem continua disponível pelo botão de fechar.
