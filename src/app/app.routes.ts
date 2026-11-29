import {Routes} from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/plants-list/plants-list.component').then(
        (m) => m.PlantsListComponent,
      ),
    title: 'Mis Plantas — Botánica Hogar',
  },
  {
    path: 'calendario',
    loadComponent: () =>
      import('./features/care-calendar/care-calendar.component').then(
        (m) => m.CareCalendarComponent,
      ),
    title: 'Calendario de Cuidados — Botánica Hogar',
  },
  {
    path: 'nueva',
    loadComponent: () =>
      import('./features/add-plant/add-plant.component').then(
        (m) => m.AddPlantComponent,
      ),
    title: 'Añadir Planta — Botánica Hogar',
  },
  {
    path: 'plantas/:id',
    loadComponent: () =>
      import('./features/plant-detail/plant-detail.component').then(
        (m) => m.PlantDetailComponent,
      ),
    title: 'Ficha de Planta — Botánica Hogar',
  },
  {
    path: '**',
    redirectTo: '',
  },
];
