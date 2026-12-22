import { expect, it } from "vitest";
import { lerPedido, montarPedido } from "@shared/pedido";

it.each([
  { origem: "Olinda, PE", dias: "5", texto: "Praia com a família" },
  { origem: "", dias: "3", texto: "Trilhas\ne cachoeiras" },
  { origem: "", dias: "", texto: "Um fim de semana em Recife" },
])("recupera os campos do pedido salvo: %o", pedido => {
  expect(lerPedido(montarPedido(pedido))).toEqual(pedido);
});
