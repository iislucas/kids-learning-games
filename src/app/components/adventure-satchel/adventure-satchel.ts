import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { assetUrl } from '../../media/default-pack';
import { CreatureDef, CreatureTreasure } from '../../adventure/creatures';

export interface SatchelGroup {
  creature: CreatureDef;
  items: (CreatureTreasure & { count: number })[];
  ownedUnique: number;
}

/**
 * Collectible treasure satchel modal for Mountain Trail Adventure mode.
 * Groups all six trail creatures and the keepsakes they gift on right answers.
 */
@Component({
  selector: 'app-adventure-satchel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="satchel-backdrop" (click)="closed.emit()">
      <section
        class="satchel card"
        role="dialog"
        aria-modal="true"
        aria-label="Adventure satchel treasures"
        (click)="$event.stopPropagation()"
      >
        <div class="satchel__head">
          <h2>🎒 Adventure Satchel</h2>
          <button
            class="satchel__close"
            type="button"
            (click)="closed.emit()"
            aria-label="Close satchel"
          >
            ✕
          </button>
        </div>
        <p class="hint">
          Meet creatures on the Mountain Trail and solve their puzzles to collect
          all their keepsakes!
        </p>

        <div class="satchel__groups">
          @for (group of groups(); track group.creature.id) {
            <div class="satchel__group">
              <div class="satchel__who">
                <img
                  class="satchel__thumb"
                  [src]="img(group.creature.file)"
                  alt=""
                  aria-hidden="true"
                />
                <strong>{{ group.creature.name }}</strong>
                <span class="hint"
                  >{{ group.ownedUnique }}/{{ group.items.length }}</span
                >
              </div>
              <ul class="satchel__items">
                @for (item of group.items; track item.id) {
                  <li
                    class="satchel__item"
                    [class.satchel__item--owned]="item.count > 0"
                    [attr.title]="item.name"
                  >
                    <span class="satchel__emoji" aria-hidden="true">{{
                      item.emoji
                    }}</span>
                    <span class="satchel__label">{{ item.name }}</span>
                    @if (item.count > 1) {
                      <span class="satchel__qty">×{{ item.count }}</span>
                    }
                  </li>
                }
              </ul>
            </div>
          }
        </div>
      </section>
    </div>
  `,
  styles: `
    .satchel-backdrop {
      position: fixed;
      inset: 0;
      z-index: 60;
      background: rgba(31, 42, 61, 0.42);
      display: grid;
      place-items: center;
      padding: 14px;
    }

    .satchel {
      width: min(440px, 100%);
      max-height: 84dvh;
      overflow-y: auto;
      padding: 16px;
    }

    .satchel__head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 6px;

      h2 {
        margin: 0;
        font-size: 1.25rem;
      }
    }

    .satchel__close {
      width: 40px;
      height: 40px;
      border: none;
      border-radius: 50%;
      background: var(--line);
      color: var(--ink);
      font-size: 1rem;
      cursor: pointer;
    }

    .satchel__groups {
      display: grid;
      gap: 12px;
      margin-top: 12px;
    }

    .satchel__who {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 6px;

      strong {
        flex: 1;
      }
    }

    .satchel__thumb {
      width: 32px;
      height: 32px;
      object-fit: contain;
    }

    .satchel__items {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
    }

    .satchel__item {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 8px;
      border-radius: 12px;
      border: 2px dashed var(--line);
      opacity: 0.45;
      filter: grayscale(1);
      font-size: 0.78rem;
      font-weight: 700;
    }

    .satchel__item--owned {
      border-style: solid;
      border-color: var(--gold);
      background: #fffaea;
      opacity: 1;
      filter: none;
    }

    .satchel__emoji {
      font-size: 1.25rem;
      flex: none;
    }

    .satchel__label {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .satchel__qty {
      font-size: 0.72rem;
      color: var(--brand);
      font-weight: 800;
    }
  `,
})
export class AdventureSatchel {
  readonly groups = input.required<readonly SatchelGroup[]>();
  readonly closed = output<void>();

  img(file: string): string {
    return assetUrl(file);
  }
}
