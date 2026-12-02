import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import AiAsistan from "./AiAsistan";
import { store } from "../data/store";

// jsdom scrollIntoView desteklemez; sohbet sayfası bunu çağırıyor.
beforeEach(() => {
  localStorage.clear();
  store.reset();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("AI Asistan sayfası", () => {
  it("başlık, yerel RAG ve n8n durumunu gösterir", async () => {
    render(<AiAsistan />);

    expect(screen.getByRole("heading", { name: /AI Asistan/i })).toBeInTheDocument();
    expect(await screen.findByText("Yerel RAG")).toBeInTheDocument();
    expect(screen.getByText("n8n yapılandırılmadı")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Test bildirimi gönder/i })).toBeDisabled();
  });

  it("örnek soruya kaynaklı yerel yanıt verir", async () => {
    render(<AiAsistan />);

    fireEvent.click(screen.getByRole("button", { name: "En çok duruş hangi makinede?" }));

    expect(await screen.findByText(/Demo verilerindeki toplam duruş/i)).toBeInTheDocument();
    expect(screen.getByText(/Kaynaklar \(/)).toBeInTheDocument();
  });

  it("boş soru gönderilemez", () => {
    render(<AiAsistan />);
    expect(screen.getByRole("button", { name: /Soruyu gönder/i })).toBeDisabled();
  });
});
