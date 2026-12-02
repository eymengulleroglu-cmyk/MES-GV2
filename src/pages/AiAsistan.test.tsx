import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AiAsistan from "./AiAsistan";
import { store } from "../data/store";

function renderPage() {
  return render(
    <MemoryRouter>
      <AiAsistan />
    </MemoryRouter>,
  );
}

// jsdom scrollIntoView desteklemez; sohbet sayfası bunu çağırıyor.
beforeEach(() => {
  localStorage.clear();
  store.reset();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("AI Asistan sayfası", () => {
  it("başlık, yerel RAG ve n8n durumunu gösterir", async () => {
    renderPage();

    expect(screen.getByRole("heading", { name: /AI Asistan/i })).toBeInTheDocument();
    expect(await screen.findByText("Yerel RAG")).toBeInTheDocument();
    expect(screen.getByText("n8n yapılandırılmadı")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Test bildirimi gönder/i })).toBeDisabled();
  });

  it("canlı özet kartlarını gösterir", () => {
    renderPage();

    expect(screen.getByRole("region", { name: "Canlı özet" })).toBeInTheDocument();
    expect(screen.getByText("Aktif iş emri")).toBeInTheDocument();
    expect(screen.getByText("Ort. OEE")).toBeInTheDocument();
    expect(screen.getByText("Bilgi tabanı")).toBeInTheDocument();
  });

  it("kategori filtresi örnek soruları daraltır", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Makine" }));

    expect(screen.getByRole("button", { name: "Bakım planları neler?" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Fire nedenleri neler?" })).not.toBeInTheDocument();
  });

  it("örnek soruya kaynaklı yerel yanıt ve takip soruları verir", async () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "En çok duruş hangi makinede?" }));

    expect(await screen.findByText(/Demo verilerindeki toplam duruş/i)).toBeInTheDocument();
    expect(screen.getByText(/Kaynaklar \(/)).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Duruş nedenleri neler?" })).toBeInTheDocument();
  });

  it("kaynakları ilgili modüle bağlar", async () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "OEE durumu nasıl?" }));

    const links = await screen.findAllByRole("link", { name: /OEE ·/ });
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]).toHaveAttribute("href", "/modul/oee");
  });

  it("sohbeti temizler", async () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "En çok duruş hangi makinede?" }));
    await screen.findByText(/Demo verilerindeki toplam duruş/i);

    fireEvent.click(screen.getByRole("button", { name: "Sohbeti temizle" }));

    expect(screen.queryByText(/Demo verilerindeki toplam duruş/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Merhaba! Ben MES-G asistanıyım/i)).toBeInTheDocument();
  });

  it("boş soru gönderilemez", () => {
    renderPage();
    expect(screen.getByRole("button", { name: /Soruyu gönder/i })).toBeDisabled();
  });
});
