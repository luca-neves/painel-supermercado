"""Rede, lojas e produtos fictícios. `falta`, `lentidao`, `desistencia` e `crises` dão a cada loja um problema diferente."""

# categoria: chance de um produto dela estar em falta num dia comum
CATEGORIAS = {"Hortifrúti": 0.095, "Açougue": 0.070, "Laticínios e frios": 0.050, "Padaria": 0.060, "Mercearia": 0.026,
              "Bebidas": 0.030, "Congelados": 0.034, "Limpeza": 0.018, "Higiene": 0.020, "Bebê e pet": 0.032}

LOJAS = [
    dict(nome="Jardim do Porto", clientes=5200, falta=0.80, lentidao=0.96, rota=33, desistencia=0.017),
    dict(nome="Vila Serena", clientes=4700, falta=0.95, lentidao=1.00, rota=35, desistencia=0.019),
    dict(nome="Estação Velha", clientes=4300, falta=1.05, lentidao=1.34, rota=39, desistencia=0.021, equipe=[((2026, 8, 3), (2026, 11, 29), 1.16)]),
    dict(nome="Lagoa Nova", clientes=3900, falta=1.00, lentidao=0.98, rota=34, desistencia=0.018,
         crises=[((2026, 9, 14), (2026, 11, 29), "Açougue", 4.2), ((2026, 9, 14), (2026, 11, 29), "Laticínios e frios", 4.0), ((2026, 9, 14), (2026, 11, 29), "Congelados", 4.5)]),
    dict(nome="Alto da Colina", clientes=3500, falta=0.90, lentidao=1.02, rota=43, desistencia=0.020),
    dict(nome="Ponte de Pedra", clientes=3300, falta=1.62, lentidao=1.05, rota=36, desistencia=0.022),
    dict(nome="Praça das Mangueiras", clientes=3000, falta=0.85, lentidao=0.92, rota=31, desistencia=0.016),
    dict(nome="Beira-Rio", clientes=2700, falta=1.10, lentidao=1.06, rota=36, desistencia=0.052),
    dict(nome="Campo Largo", clientes=2500, falta=1.00, lentidao=1.10, rota=45, desistencia=0.020),
    dict(nome="Santa Aurora", clientes=2200, falta=0.88, lentidao=0.97, rota=33, desistencia=0.018, equipe=[((2025, 12, 1), (2026, 3, 29), 1.20)]),
    dict(nome="Moinho", clientes=1900, falta=1.18, lentidao=1.04, rota=37, desistencia=0.023),
    dict(nome="Farol do Sul", clientes=1500, falta=0.92, lentidao=0.94, rota=32, desistencia=0.017),
]

_LISTA = {
    "Hortifrúti": "Banana prata kg:6.9:100|Tomate kg:8.5:82|Cebola kg:5.4:70|Batata kg:6.2:72|Alface un:3.9:60|Cenoura kg:5.9:52|Maçã kg:11.9:48|Limão kg:6.5:46|Laranja kg:5.2:44|Mamão kg:8.9:40|Alho 200 g:9.8:42|Abacate kg:9.9:26|Morango bandeja:12.9:24|Uva bandeja:13.9:22|Brócolis un:7.9:24|Pepino kg:5.8:20|Cheiro-verde un:3.2:38|Manga kg:8.4:22",
    "Açougue": "Peito de frango kg:22.9:58|Patinho moído kg:39.9:46|Contrafilé kg:54.9:26|Coxa e sobrecoxa kg:14.9:34|Linguiça toscana kg:23.9:28|Acém kg:34.9:24|Costela kg:29.9:14|Filé de tilápia kg:49.9:16|Picanha kg:79.9:12|Lombo suíno kg:26.9:12",
    "Laticínios e frios": "Leite integral 1 L:5.8:96|Leite desnatado 1 L:5.9:40|Ovos dúzia:12.9:78|Muçarela 200 g:13.9:56|Presunto 200 g:10.9:44|Manteiga 200 g:12.5:46|Requeijão 200 g:8.9:42|Iogurte natural:4.9:36|Iogurte bandeja:9.9:38|Queijo minas 500 g:24.9:26|Creme de leite:4.2:50|Leite condensado:7.5:40|Peito de peru 200 g:13.5:22|Parmesão ralado:7.9:20",
    "Padaria": "Pão de forma:9.9:58|Pão francês kg:18.9:44|Pão integral:12.9:30|Bolo caseiro:19.9:16|Torrada:6.9:20|Bisnaguinha:8.9:24|Pão de queijo kg:32.9:18",
    "Mercearia": "Arroz 5 kg:28.9:62|Feijão preto 1 kg:8.9:52|Feijão carioca 1 kg:8.5:36|Açúcar 1 kg:4.9:46|Café 500 g:24.9:60|Óleo de soja:8.2:48|Azeite 500 ml:39.9:30|Macarrão espaguete:5.2:50|Macarrão penne:5.4:28|Molho de tomate:3.6:54|Farinha de trigo:5.6:30|Farinha de mandioca:6.9:18|Sal 1 kg:2.9:22|Biscoito recheado:3.9:40|Biscoito água e sal:5.5:36|Aveia 500 g:8.9:24|Granola:17.9:14|Milho em lata:4.5:32|Atum em lata:9.5:30|Sardinha em lata:6.5:16|Maionese:9.9:22|Ketchup:9.5:20|Achocolatado:10.9:26|Chocolate barra:8.9:34|Castanha-do-pará:21.9:10|Tapioca:7.9:20|Fubá:3.9:14|Vinagre:3.8:14",
    "Bebidas": "Água 1,5 L:3.2:52|Água com gás:3.6:26|Refrigerante cola 2 L:11.9:48|Refrigerante guaraná 2 L:9.5:34|Cerveja lata 350 ml:4.2:44|Cerveja long neck:6.9:26|Suco integral 1 L:14.9:26|Suco néctar 1 L:6.9:24|Vinho tinto:39.9:12|Água de coco 1 L:12.9:20|Energético:9.9:14|Chá pronto:7.5:12",
    "Congelados": "Pizza congelada:19.9:30|Lasanha:18.9:24|Batata frita 1 kg:21.9:24|Hambúrguer:19.9:24|Nuggets:15.9:22|Sorvete 1,5 L:27.9:20|Açaí 1 L:24.9:16|Legumes congelados:12.9:14|Pão de alho:16.9:14",
    "Limpeza": "Detergente:2.9:52|Sabão em pó 1,6 kg:21.9:34|Sabão líquido 3 L:36.9:22|Amaciante 2 L:16.9:28|Água sanitária 2 L:7.9:30|Desinfetante:8.9:26|Multiuso:6.5:26|Esponja:5.9:30|Saco de lixo:12.9:26|Papel toalha:7.9:34|Limpa-vidros:10.9:10|Álcool 1 L:9.9:18",
    "Higiene": "Papel higiênico 12 un:22.9:50|Sabonete:3.2:44|Creme dental:6.9:36|Xampu:18.9:22|Condicionador:19.9:18|Desodorante:14.9:24|Absorvente:9.9:16|Fio dental:9.5:12|Lenço umedecido:11.9:16|Aparelho de barbear:16.9:8",
    "Bebê e pet": "Fralda pacote:59.9:18|Fórmula infantil:64.9:8|Papinha:7.9:10|Ração cães 3 kg:54.9:14|Ração gatos 3 kg:62.9:12|Sachê gatos:3.5:22|Areia para gatos:19.9:14|Petisco cães:12.9:12",
}
PRODUTOS = [(nome, cat, float(preco), float(peso)) for cat, texto in _LISTA.items() for nome, preco, peso in (p.rsplit(":", 2) for p in texto.split("|"))]
